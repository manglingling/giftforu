"""Astral Bazaar gift service, backed by SQLite and the Python standard library."""

import argparse
import base64
import binascii
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
from collections import deque
from contextlib import closing, contextmanager
from datetime import date, datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import CookieError, SimpleCookie
from urllib.parse import parse_qs, urlsplit
from threading import Lock
import time
import webbrowser

from maze_game import DEFAULT_REGION_SIZE, MAX_REGION_SIZE, MIN_REGION_SIZE, generate_maze, valid_solution
from market_games import MARKET_DIFFICULTY, MARKET_GAMES, generate_market_game, valid_market_solution


ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'dist'
NODE = ROOT / 'runtime' / 'bin' / 'node'
ARCADE_GAMES = set(MARKET_GAMES) | {'skies'}
PRICE = 160
MAZE_REWARD = 100
GAME_REWARDS = {'maze': MAZE_REWARD, 'rails': 45, 'kitchen': 25, 'echo': 35, 'candy': 60, 'sort': 50, 'skies': 0}
GAME_DIFFICULTY = {
    'skies': {'limit': {'label': '速度上限（%）', 'default': 100, 'min': 65, 'max': 100},
              'revives': {'label': '每局复活次数', 'default': 3, 'min': 0, 'max': 10}},
    'maze': {'region_size': {'label': '区域边长（格）', 'default': DEFAULT_REGION_SIZE,
                             'min': MIN_REGION_SIZE, 'max': MAX_REGION_SIZE}},
    **MARKET_DIFFICULTY,
}
ACTIVITY_KINDS = ('login', 'logout', 'game_start', 'game_finish', 'game_end',
                  'draw', 'exchange', 'recycle', 'ship', 'cancel', 'prize_request')
BEIJING_TIME = timezone(timedelta(hours=8))
ADMIN_COOKIE = 'bazaar_admin'
SUPER_COOKIE = 'bazaar_super'
PLAYER_COOKIE = 'bazaar_player'
LINK_PATTERN = re.compile(r'[a-z0-9_-]{1,64}')
SESSION_AGE = 8 * 3600
PLACEHOLDER = re.compile(r'\{([a-z]+)\}')
GRADES = 'CBAS'
GIFT_COLUMNS = '''id TEXT PRIMARY KEY, market TEXT NOT NULL REFERENCES market_settings(id),
    name TEXT NOT NULL, icon TEXT NOT NULL, grade TEXT NOT NULL CHECK(grade IN ('C','B','A','S')),
    weight INTEGER NOT NULL CHECK(weight>=0), stock INTEGER NOT NULL CHECK(stock>=0),
    stars INTEGER NOT NULL CHECK(stars>=0), gold INTEGER NOT NULL CHECK(gold>=0),
    active INTEGER NOT NULL CHECK(active IN (0,1)),
    description TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '' '''
GIFT_FIELDS = 'id,market,name,icon,grade,weight,stock,stars,gold,active,description,image'
MAX_BATCH = 300
BATCH_BODY_LIMIT = 96 * 1024
RECYCLE_STARS, RECYCLE_GOLD = 100, 60
RECYCLE_FIELDS = ('recycle_stars', 'recycle_gold')
PRICE_FIELDS = ('stars', 'gold', *RECYCLE_FIELDS, 'exchange_enabled')
BATCH_GIFT_FIELDS = (*PRICE_FIELDS, 'weight', 'stock', 'grade', 'active')
RECYCLE_QUOTE_COLUMNS = '''gifts.recycle_stars AS configured_recycle_stars,
                           gifts.recycle_gold AS configured_recycle_gold'''
SEEDS = {
    'astral': [('dust', '星辉碎片', '✧', 'B'), ('shard', '月银晶簇', '◈', 'B'),
               ('chest', '紫晶宝匣', '⬢', 'B'), ('compass', '苍穹罗盘', '⊙', 'A'),
               ('ticket', '绯夜通行证', '◇', 'A'), ('chestGold', '流金宝匣', '⬡', 'A'),
               ('crown', '星冠幻灵', '✦', 'S'), ('wheel', '鎏金星轮', '☀', 'S'),
               ('astrolabe', '永夜星盘', '✵', 'S'),
               ('starSticker', '星点贴纸', '✨', 'C'), ('nightToffee', '夜航太妃糖', '🍬', 'C'),
               ('moonClip', '弯月书夹', '🌙', 'C'), ('cloudPin', '云朵别针', '☁️', 'C'),
               ('stardustCard', '流星明信片', '☄️', 'C'), ('orbitBadge', '星轨徽章', '🪐', 'B'),
               ('wishBottle', '微光许愿瓶', '🫙', 'B'), ('moonLamp', '月湾夜灯', '🏮', 'A'),
               ('starBear', '星夜玩具熊', '🧸', 'A'), ('auroraLantern', '极光琉璃灯', '🌌', 'S'),
               ('planetBox', '行星珍藏礼盒', '🎁', 'S')],
    'grove': [('sprout', '新芽邮票', '🌱', 'B'), ('berry', '风铃莓果', '🫐', 'B'),
              ('leaf', '四叶信笺', '☘', 'B'), ('acorn', '橡果礼篮', '🌰', 'A'),
              ('honey', '晨露蜜罐', '🍯', 'A'), ('mushroom', '小伞菇灯', '🍄', 'A'),
              ('tree', '翡翠树灵', '🌳', 'S'), ('fox', '云林小狐', '🦊', 'S'),
              ('butterfly', '花境蝶语', '🦋', 'S'),
              ('fernCard', '蕨叶书签', '🌿', 'C'), ('dewPetal', '晨露花瓣', '🌼', 'C'),
              ('cloudSeed', '云间种子包', '🌾', 'C'), ('riverPebble', '溪谷圆石', '🪨', 'C'),
              ('gardenSticker', '岛屿贴纸', '🍀', 'C'), ('apricotJam', '云谷杏子酱', '🍑', 'B'),
              ('reedFlute', '河岸芦笛', '🎶', 'B'), ('orchidPot', '云兰小盆栽', '🪴', 'A'),
              ('windChime', '叶铃挂饰', '🎐', 'A'), ('forestHamper', '云林丰收礼篮', '🧺', 'S'),
              ('gardenTerrarium', '浮岛玻璃花房', '🌷', 'S')],
    'kitchen': [('croissant', '黄油牛角包', '🥐', 'B'), ('cookie', '巧克力曲奇', '🍪', 'B'),
                ('pudding', '焦糖布丁', '🍮', 'B'), ('pizza', '炉烤迷你披萨', '🍕', 'A'),
                ('sandwich', '烤芝士三明治', '🥪', 'A'), ('berrycake', '草莓奶油蛋糕', '🍰', 'A'),
                ('brunch', '周末早午餐礼盒', '🥞', 'S'), ('pastry', '法式甜点礼盒', '🧁', 'S'),
                ('chocolate', '手工巧克力礼盒', '🍫', 'S'),
                ('butterCracker', '海盐薄饼', '🧂', 'C'), ('lemonCandy', '柠檬糖', '🍋', 'C'),
                ('toastBite', '迷你黄油吐司', '🍞', 'C'), ('popcorn', '焦糖爆米花', '🍿', 'C'),
                ('riceCracker', '芝麻米饼', '🍘', 'C'), ('pretzel', '椒盐蝴蝶饼', '🥨', 'B'),
                ('fruitJelly', '什锦果冻', '🍇', 'B'), ('cheesecake', '巴斯克芝士蛋糕', '🍰', 'A'),
                ('spiceBento', '香料烤鸡便当', '🍱', 'A'), ('teaSet', '午后奶茶甜点礼盒', '🧋', 'S'),
                ('bakersBox', '烘焙师收藏礼盒', '🎂', 'S')],
    'candy': [
        ('strawberryDrops', '草莓夹心硬糖', '🍬', 'C', 'candy'),
        ('mintTwists', '薄荷奶糖', '🍬', 'C', 'mint'),
        ('grapeGummies', '葡萄果汁软糖', '🍇', 'C', 'jelly'),
        ('saltedPretzel', '海盐蝴蝶饼', '🥨', 'C', 'pretzel'),
        ('caramelPopcorn', '焦糖爆米花', '🍿', 'C', 'popcorn'),
        ('vanillaPillows', '香草夹心棉花糖', '🍡', 'B', 'pillows'),
        ('berrySwirl', '草莓旋纹棒棒糖', '🍭', 'B', 'pop'),
        ('chocolateCookie', '巧克力豆曲奇', '🍪', 'B', 'cookie'),
        ('hazelnutWafer', '榛子夹心威化', '🧇', 'B', 'wafer'),
        ('mintDonut', '薄荷糖霜甜甜圈', '🍩', 'B', 'donut'),
        ('berryFloss', '莓果云朵棉花糖', '🍡', 'A', 'fluff'),
        ('rainbowPillows', '彩虹棉花糖拼包', '🍡', 'A', 'pillows'),
        ('fruitCandyJar', '什锦果味糖罐', '🍬', 'A', 'jar'),
        ('crunchChocolate', '可可脆心巧克力', '🍫', 'A', 'chocolate'),
        ('bakeryOvenTin', '威化曲奇礼罐', '🍪', 'A', 'biscuitBox'),
        ('cottonCloudBox', '梦幻棉花糖礼盒', '🍡', 'S', 'fluff'),
        ('candyBazaarBox', '棉糖集市全景零食礼盒', '🎁', 'S', 'box'),
        ('giantSwirl', '巨型彩虹棒棒糖', '🍭', 'S', 'pop'),
        ('teaPartyTin', '午后曲奇甜点大礼盒', '🍪', 'S', 'biscuitBox'),
        ('rainbowTreatBox', '彩虹软糖巧克力礼盒', '🍬', 'S', 'sugarBox'),
    ],
    'scrap': [
        ('paperNotes', '再生纸便签', '📃', 'C', 'paper'),
        ('bottle', '再生玻璃瓶', '🫙', 'C', 'bottle'),
        ('canKeyring', '铝罐钥匙扣', '🗝️', 'C', 'can'),
        ('patchStickers', '旧料拼色贴纸', '🏷️', 'C', 'sticker'),
        ('recyclePin', '环保分类徽章', '♻️', 'C', 'recycle'),
        ('cottonTote', '再生棉帆布袋', '👜', 'B', 'tote'),
        ('woodCoaster', '旧木拼接杯垫', '🪵', 'B', 'wood'),
        ('glassVase', '再生玻璃小花瓶', '🏺', 'B', 'vase'),
        ('gearCharm', '回收金属齿轮挂饰', '⚙️', 'B', 'gear'),
        ('fabricPouch', '废布拼接笔袋', '👝', 'B', 'pouch'),
        ('canvasOrganizer', '再生帆布收纳包', '👜', 'A', 'pouch'),
        ('tinPlanter', '旧铁罐多肉盆栽', '🪴', 'A', 'planter'),
        ('workLamp', '翻新磁吸工作灯', '🔦', 'A', 'lamp'),
        ('gearMusicBox', '齿轮发条音乐盒', '🎵', 'A', 'music'),
        ('recycledJournal', '再生纸手账套装', '📓', 'A', 'journal'),
        ('heartGift', '爱心再生礼盒', '💝', 'S', 'heartbox'),
        ('repairKit', '旧物改造工具套装', '🧰', 'S', 'toolbox'),
        ('salvageCar', '手作废车模型', '🚗', 'S', 'car'),
        ('magneticCrane', '再生金属吊车摆件', '🏗️', 'S', 'crane'),
        ('homeGift', '再生家居精选礼盒', '🎁', 'S', 'homebox'),
    ],
}


class Invalid(Exception):
    def __init__(self, message, status=400, code='errRequest', **values):
        self.status = status
        self.code = code
        self.values = values
        super().__init__(message)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_digest(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 600_000).hex()


def text(data, key, length, required=True):
    value = data.get(key, '')
    if not isinstance(value, str) or (length is not None and len(value) > length) or (required and not value.strip()):
        raise Invalid(f'请检查字段 {key}')
    return value.strip()


def number(data, key, low=0, high=1_000_000):
    value = data.get(key)
    if type(value) is not int or value < low or value > high:
        raise Invalid(f'请检查数值 {key}')
    return value


def history_date(data, key):
    value = text(data, key, 10, False)
    if not value:
        return None
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() == value:
            return parsed
    except ValueError:
        pass
    raise Invalid('请选择有效的日期')


def selected_ids(data, maximum_length):
    values = data.get('ids')
    if not isinstance(values, list) or not 1 <= len(values) <= MAX_BATCH:
        raise Invalid(f'请选择 1 至 {MAX_BATCH} 件礼物', 400, 'errBatch')
    ids = [text({'id': value}, 'id', maximum_length) for value in values]
    if len(set(ids)) != len(ids):
        raise Invalid('选中的礼物有重复', 400, 'errBatch')
    return ids


class Store:
    def __init__(self, db):
        self.db = db
        db.parent.mkdir(parents=True, exist_ok=True)
        self.login_lock = Lock()
        self.login_attempts = {role: deque() for role in ('player','admin','super')}

    def connect(self):
        c = sqlite3.connect(self.db, timeout=10)
        c.row_factory = sqlite3.Row
        c.execute('PRAGMA foreign_keys=ON')
        return c

    @contextmanager
    def transaction(self):
        with closing(self.connect()) as c, c:
            c.execute('BEGIN IMMEDIATE')
            yield c

    @staticmethod
    def credentials(data, minimum_length=12, *, unrestricted=False):
        username = text(data, 'username', None if unrestricted else 48)
        password = data.get('password')
        if unrestricted:
            if not isinstance(password, str) or not password:
                raise Invalid('请填写密码')
        elif not isinstance(password, str) or not minimum_length <= len(password) <= 128 or not password.strip():
            raise Invalid(f'请设置 {minimum_length} 至 128 字符的密码')
        salt = secrets.token_hex(24)
        return username, salt, password_digest(password, salt)

    def authenticate(self, c, data, role, account_table, sessions_table):
        with self.login_lock:
            attempts = self.login_attempts[role]
            now = time.monotonic()
            while attempts and now-attempts[0]>=60:
                attempts.popleft()
            if len(attempts)>=12:
                raise Invalid('登录尝试过多，请稍后重试', 429, 'errLoginRate')
            attempts.append(now)
        username = text(data, 'username', None if role != 'super' else 48)
        password = data.get('password')
        if not isinstance(password, str) or not password or (role == 'super' and len(password) > 128):
            raise Invalid('账号或密码不正确', 401, 'errLogin')
        account = c.execute(f'SELECT * FROM {account_table} WHERE slot=1').fetchone()
        entered = password_digest(password, account['salt'] if account else '00'*24)
        if not account or not secrets.compare_digest(entered, account['password_hash']) or username != account['username']:
            raise Invalid('账号或密码不正确', 401, 'errLogin')
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        c.execute(f'DELETE FROM {sessions_table} WHERE expires<=?', (now,))
        c.execute(f'INSERT INTO {sessions_table} VALUES (?,?)', (digest(token), now+SESSION_AGE))
        return token, account

class Bazaar(Store):
    def __init__(self, db, web):
        super().__init__(db)
        self.web = web
        self.markets = json.loads((web / 'markets.json').read_text(encoding='utf-8'))
        groups = json.loads((web / 'copy.json').read_text(encoding='utf-8'))
        self.copy_defaults = {key: entry[1] for _, fields in groups.values() for key, entry in fields.items()}
        with closing(self.connect()) as c:
            c.execute('PRAGMA journal_mode=WAL')
            c.executescript('''
                CREATE TABLE IF NOT EXISTS admin_account (
                    slot INTEGER PRIMARY KEY CHECK(slot=1), username TEXT NOT NULL,
                    salt TEXT NOT NULL, password_hash TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS admin_sessions (
                    secret TEXT PRIMARY KEY, expires INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS text_overrides (
                    scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
                    PRIMARY KEY(scope,key));
                CREATE TABLE IF NOT EXISTS gift_media (
                    hash TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL);
                CREATE TABLE IF NOT EXISTS players (
                    id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
                    stars INTEGER NOT NULL CHECK(stars>=0), gold INTEGER NOT NULL CHECK(gold>=0));
                CREATE TABLE IF NOT EXISTS main_account (
                    slot INTEGER PRIMARY KEY CHECK(slot=1), player TEXT UNIQUE NOT NULL REFERENCES players(id),
                    username TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS main_sessions (
                    secret TEXT PRIMARY KEY, expires INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS market_settings (
                    id TEXT PRIMARY KEY, grade TEXT NOT NULL CHECK(grade IN ('A','S')),
                    pity_limit INTEGER NOT NULL CHECK(pity_limit>0));
                CREATE TABLE IF NOT EXISTS progress (
                    player TEXT REFERENCES players(id), market TEXT REFERENCES market_settings(id),
                    total INTEGER NOT NULL, position INTEGER NOT NULL, pity INTEGER NOT NULL,
                    PRIMARY KEY(player,market));
                CREATE TABLE IF NOT EXISTS board_motion (
                    player TEXT NOT NULL REFERENCES players(id), market TEXT NOT NULL REFERENCES market_settings(id),
                    run TEXT NOT NULL, position INTEGER NOT NULL, step INTEGER NOT NULL,
                    route TEXT NOT NULL, length INTEGER NOT NULL, PRIMARY KEY(player,market));
                CREATE TABLE IF NOT EXISTS board_epoch (
                    slot INTEGER PRIMARY KEY CHECK(slot=1), revision INTEGER NOT NULL);
                INSERT OR IGNORE INTO board_epoch(slot,revision) VALUES (1,0);
                CREATE TABLE IF NOT EXISTS workspace_settings (
                    slot INTEGER PRIMARY KEY CHECK(slot=1),
                    games_enabled INTEGER NOT NULL DEFAULT 0 CHECK(games_enabled IN (0,1)));
                INSERT OR IGNORE INTO workspace_settings(slot) VALUES (1);
                CREATE TABLE IF NOT EXISTS maze_runs (
                    player TEXT PRIMARY KEY REFERENCES players(id), id TEXT NOT NULL,
                    size INTEGER NOT NULL, start_cell INTEGER NOT NULL, exit_cell INTEGER NOT NULL, passages TEXT NOT NULL,
                    reward INTEGER NOT NULL CHECK(reward>=0), completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)));
                CREATE TABLE IF NOT EXISTS maze_previews (
                    session TEXT PRIMARY KEY REFERENCES admin_sessions(secret) ON DELETE CASCADE,
                    id TEXT NOT NULL, size INTEGER NOT NULL, start_cell INTEGER NOT NULL, exit_cell INTEGER NOT NULL,
                    passages TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)));
                CREATE TABLE IF NOT EXISTS maze_daily_usage (
                    player TEXT NOT NULL REFERENCES players(id), day TEXT NOT NULL,
                    started INTEGER NOT NULL CHECK(started>0), PRIMARY KEY(player,day));
                CREATE TABLE IF NOT EXISTS game_rules (
                    game TEXT PRIMARY KEY, display_order INTEGER NOT NULL,
                    enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
                    reward INTEGER NOT NULL CHECK(reward>=0), daily_limit INTEGER NOT NULL CHECK(daily_limit>=0));
                CREATE TABLE IF NOT EXISTS game_daily_usage (
                    player TEXT NOT NULL REFERENCES players(id), day TEXT NOT NULL,
                    game TEXT NOT NULL REFERENCES game_rules(game), started INTEGER NOT NULL CHECK(started>0),
                    PRIMARY KEY(player,day,game));
                CREATE TABLE IF NOT EXISTS market_game_runs (
                    player TEXT NOT NULL REFERENCES players(id), game TEXT NOT NULL, id TEXT NOT NULL,
                    layout TEXT NOT NULL, reward INTEGER NOT NULL CHECK(reward>=0), started_day TEXT NOT NULL,
                    completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
                    skipped INTEGER NOT NULL DEFAULT 0 CHECK(skipped IN (0,1)), PRIMARY KEY(player,game));
                CREATE TABLE IF NOT EXISTS market_game_previews (
                    session TEXT NOT NULL REFERENCES admin_sessions(secret) ON DELETE CASCADE,
                    game TEXT NOT NULL, id TEXT NOT NULL, layout TEXT NOT NULL,
                    completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)), PRIMARY KEY(session,game));
                CREATE TABLE IF NOT EXISTS player_activity (
                    id INTEGER PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id),
                    created TEXT NOT NULL, kind TEXT NOT NULL, market TEXT NOT NULL DEFAULT '',
                    game TEXT NOT NULL DEFAULT '', started_day TEXT, round_id TEXT NOT NULL DEFAULT '',
                    quantity INTEGER NOT NULL DEFAULT 1, stars INTEGER, gold INTEGER,
                    refunded INTEGER NOT NULL DEFAULT 0, gifts TEXT NOT NULL DEFAULT '[]');
                CREATE INDEX IF NOT EXISTS player_activity_time ON player_activity(player,created DESC,id DESC);
                CREATE INDEX IF NOT EXISTS player_activity_games ON player_activity(player,started_day,game)
                    WHERE game<>'';
                CREATE TABLE IF NOT EXISTS grade_odds (
                    market TEXT PRIMARY KEY REFERENCES market_settings(id),
                    c INTEGER NOT NULL DEFAULT 4500 CHECK(c BETWEEN 0 AND 10000),
                    b INTEGER NOT NULL DEFAULT 3500 CHECK(b BETWEEN 0 AND 10000),
                    a INTEGER NOT NULL DEFAULT 1700 CHECK(a BETWEEN 0 AND 10000),
                    s INTEGER NOT NULL DEFAULT 300 CHECK(s BETWEEN 0 AND 10000),
                    CHECK(c+b+a+s=10000));
                CREATE TABLE IF NOT EXISTS items (
                    id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id),
                    gift TEXT NOT NULL REFERENCES gifts(id), market TEXT NOT NULL, name TEXT NOT NULL,
                    icon TEXT NOT NULL, grade TEXT NOT NULL, source TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'held' CHECK(status IN ('held','pending','recycled','shipped')),
                    recipient TEXT, phone TEXT, address TEXT, carrier TEXT, tracking TEXT,
                    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, changed TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
                CREATE INDEX IF NOT EXISTS items_player ON items(player,created);
                CREATE TABLE IF NOT EXISTS requests (
                    player TEXT REFERENCES players(id), id TEXT, operation TEXT, result TEXT,
                    PRIMARY KEY(player,id));
                CREATE TABLE IF NOT EXISTS prize_requests (
                    id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id),
                    market TEXT NOT NULL REFERENCES market_settings(id), name TEXT NOT NULL, description TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
                    reply TEXT NOT NULL DEFAULT '', created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    reviewed TEXT);
                CREATE INDEX IF NOT EXISTS prize_requests_player ON prize_requests(player,created);
            ''')
            self.migrate_gifts(c)
            with c:
                c.execute('BEGIN IMMEDIATE')
                self.ensure_column(c, 'market_settings', 'price', f'INTEGER NOT NULL DEFAULT {PRICE}')
                self.ensure_column(c, 'board_epoch', 'serial', 'INTEGER NOT NULL DEFAULT 0')
                self.ensure_column(c, 'workspace_settings', 'game_type', "TEXT NOT NULL DEFAULT 'none' CHECK(game_type IN ('none','maze'))")
                # Keep the original selector readable by deployments that support only the maze.
                self.ensure_column(c, 'workspace_settings', 'market_game', "TEXT NOT NULL DEFAULT ''")
                self.ensure_column(c, 'workspace_settings', 'maze_reward', f'INTEGER NOT NULL DEFAULT {MAZE_REWARD} CHECK(maze_reward>=0)')
                self.ensure_column(c, 'workspace_settings', 'maze_daily_limit', 'INTEGER NOT NULL DEFAULT 0 CHECK(maze_daily_limit>=0)')
                self.ensure_column(c, 'workspace_settings', 'maze_region_size',
                                   f'INTEGER NOT NULL DEFAULT {DEFAULT_REGION_SIZE} '
                                   f'CHECK(maze_region_size BETWEEN {MIN_REGION_SIZE} AND {MAX_REGION_SIZE})')
                self.ensure_column(c, 'maze_runs', 'started_day', 'TEXT')
                self.ensure_column(c, 'maze_runs', 'skipped', 'INTEGER NOT NULL DEFAULT 0 CHECK(skipped IN (0,1))')
                self.ensure_column(c, 'game_rules', 'difficulty', "TEXT NOT NULL DEFAULT '{}'")
                self.ensure_column(c, 'market_game_runs', 'best_score', 'INTEGER NOT NULL DEFAULT 0')
                self.migrate_game_rules(c)
                self.ensure_column(c, 'gifts', 'archived', 'INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))')
                if self.ensure_column(c, 'gifts', 'exchange_enabled', 'INTEGER NOT NULL DEFAULT 0 CHECK(exchange_enabled IN (0,1))'):
                    c.execute('UPDATE gifts SET exchange_enabled=1 WHERE active=1 AND archived=0 AND (stars>0 OR gold>0)')
                for key, value in zip(RECYCLE_FIELDS, (RECYCLE_STARS, RECYCLE_GOLD)):
                    self.ensure_column(c, 'gifts', key, f'INTEGER NOT NULL DEFAULT {value} CHECK({key}>=0)')
                self.ensure_column(c, 'items', 'description', "TEXT NOT NULL DEFAULT ''")
                self.ensure_column(c, 'items', 'image', "TEXT NOT NULL DEFAULT ''")
                self.ensure_column(c, 'items', 'exchange_stars', 'INTEGER')
                self.ensure_column(c, 'items', 'exchange_gold', 'INTEGER')
                self.ensure_column(c, 'items', 'recycle_stars', 'INTEGER')
                self.ensure_column(c, 'items', 'recycle_gold', 'INTEGER')
                self.ensure_column(c, 'workspace_settings', 'activity_since', 'TEXT')
                self.migrate_player_activity(c)
                for mid, market in self.markets.items():
                    pity = market['pity']
                    c.execute('INSERT OR IGNORE INTO market_settings(id,grade,pity_limit) VALUES (?,?,?)', (mid, pity['grade'], pity['limit']))
                    c.execute('INSERT OR IGNORE INTO grade_odds(market) VALUES (?)', (mid,))
                self.seed_gifts(c)

    def seed_gifts(self, c, *, restore=False):
        defaults = []
        media = {}
        for mid in self.markets:
            for gid, name, icon, grade, *art in SEEDS[mid]:
                stars, gold = {'C': (105, 60), 'B': (110, 60), 'A': (230, 80), 'S': (430, 150)}[grade]
                stock = {'C': 100, 'B': 80, 'A': 35, 'S': 12}[grade]
                image = ''
                if art:
                    key = (mid, art[0])
                    if key not in media:
                        contents = (self.web / f'{mid}-icons' / f'{art[0]}.png').read_bytes()
                        media[key] = hashlib.sha256(contents).hexdigest()
                        c.execute('INSERT OR IGNORE INTO gift_media(hash,mime,data) VALUES (?,?,?)',
                                  (media[key], 'image/png', contents))
                    image = media[key]
                defaults.append((f'{mid}-{gid}', mid, name, icon, grade, 10, stock, stars, gold, image, RECYCLE_STARS, RECYCLE_GOLD))
        insert = '''INSERT INTO gifts(id,market,name,icon,grade,weight,stock,stars,gold,image,recycle_stars,recycle_gold,active,exchange_enabled)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,1) ON CONFLICT(id) '''
        if restore:
            # Archive additions and restore built-in IDs in place for historical references.
            c.execute('UPDATE gifts SET active=0,archived=1 WHERE active<>0 OR archived<>1')
            insert += '''DO UPDATE SET market=excluded.market,name=excluded.name,icon=excluded.icon,
                        grade=excluded.grade,weight=excluded.weight,stock=excluded.stock,stars=excluded.stars,
                        gold=excluded.gold,recycle_stars=excluded.recycle_stars,recycle_gold=excluded.recycle_gold,
                        active=1,exchange_enabled=1,archived=0,description='',image=excluded.image '''
        else:
            insert += 'DO NOTHING'
        c.executemany(insert,defaults)

    @staticmethod
    def ensure_column(c, table, column, definition):
        if column not in {row['name'] for row in c.execute(f'PRAGMA table_info({table})')}:
            c.execute(f'ALTER TABLE {table} ADD COLUMN {column} {definition}')
            return True
        return False

    def migrate_gifts(self, c):
        # Keep the gifts table name and row IDs so existing item foreign keys remain valid.
        c.execute('PRAGMA foreign_keys=OFF')
        try:
            with c:
                c.execute('BEGIN IMMEDIATE')
                schema = c.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='gifts'").fetchone()
                if not schema:
                    c.execute(f'CREATE TABLE gifts ({GIFT_COLUMNS})')
                elif "'C'" not in schema['sql']:
                    self.ensure_column(c, 'gifts', 'description', "TEXT NOT NULL DEFAULT ''")
                    self.ensure_column(c, 'gifts', 'image', "TEXT NOT NULL DEFAULT ''")
                    c.execute(f'CREATE TABLE gifts_next ({GIFT_COLUMNS})')
                    c.execute(f'INSERT INTO gifts_next(rowid,{GIFT_FIELDS}) SELECT rowid,{GIFT_FIELDS} FROM gifts')
                    c.execute('DROP TABLE gifts')
                    c.execute('ALTER TABLE gifts_next RENAME TO gifts')
                    if c.execute('PRAGMA foreign_key_check(items)').fetchone():
                        raise sqlite3.IntegrityError('Existing item references an invalid gift')
        finally:
            c.execute('PRAGMA foreign_keys=ON')

    @staticmethod
    def rates(c, market):
        row = c.execute('SELECT c,b,a,s FROM grade_odds WHERE market=?', (market,)).fetchone()
        return dict(zip(GRADES, row))

    @staticmethod
    def weighted(choices, weight):
        ticket = secrets.randbelow(sum(map(weight, choices)))
        for choice in choices:
            ticket -= weight(choice)
            if ticket < 0:
                return choice

    @staticmethod
    def grade_options(rates, available, guarantee):
        choices = {grade: weight for grade, weight in rates.items() if grade in available and weight}
        if guarantee:
            threshold = GRADES.index(guarantee)
            eligible = [grade for grade in GRADES[threshold:] if grade in available]
            if not eligible:
                return {}
            target = eligible[0]
            lower = [grade for grade in choices if GRADES.index(grade) < threshold]
            displaced = sum(choices.pop(grade) for grade in lower)
            if displaced or not choices:
                choices[target] = choices.get(target, 0) + (displaced or 1)
        return choices

    def set_admin(self, c, data):
        username, salt, hashed = self.credentials(data, unrestricted=True)
        c.execute('''INSERT INTO admin_account VALUES (1,?,?,?) ON CONFLICT(slot) DO UPDATE SET
                     username=excluded.username,salt=excluded.salt,password_hash=excluded.password_hash''',
                  (username, salt, hashed))
        c.execute('DELETE FROM admin_sessions')

    @staticmethod
    def admin_session(c, token):
        if not token or not c.execute('SELECT 1 FROM admin_sessions WHERE secret=? AND expires>?',
                                      (digest(token), int(time.time()))).fetchone():
            raise Invalid('请先登录后台', 401)

    def save_copy(self, c, data):
        scope = text(data, 'scope', 25)
        if scope != 'global':
            self.market(scope)
        changes = data.get('values')
        if not isinstance(changes, dict) or len(changes) > len(self.copy_defaults):
            raise Invalid('文案设置无效')
        for key, value in changes.items():
            default = self.copy_defaults.get(key)
            market_name = any(key in (mid+'Name', mid+'Mark') for mid in self.markets)
            if default is None or (scope != 'global' and market_name):
                raise Invalid('该文案无法在此范围修改')
            if value is None:
                c.execute('DELETE FROM text_overrides WHERE scope=? AND key=?', (scope,key))
                continue
            if not isinstance(value, str) or len(value) > (120 if market_name else 800) or not value.strip():
                raise Invalid('文案不能为空，且不能超过字段长度')
            if set(PLACEHOLDER.findall(value)) - set(PLACEHOLDER.findall(default)):
                raise Invalid('文案包含不支持的替换变量')
            c.execute('''INSERT INTO text_overrides VALUES (?,?,?)
                         ON CONFLICT(scope,key) DO UPDATE SET value=excluded.value''', (scope,key,value))

    @staticmethod
    def save_media(c, data):
        mime = data.get('mime')
        signatures = {'image/png': b'\x89PNG\r\n\x1a\n', 'image/jpeg': b'\xff\xd8\xff',
                      'image/gif': b'GIF8', 'image/webp': b'RIFF'}
        if not isinstance(mime, str) or mime not in signatures:
            raise Invalid('请选择 PNG、JPEG、GIF 或 WebP 图片')
        try:
            raw = base64.b64decode(text(data, 'base64', 350000), validate=True)
        except (ValueError, binascii.Error):
            raise Invalid('无法读取这张图片') from None
        if not 12 <= len(raw) <= 256*1024 or not raw.startswith(signatures[mime]) or (mime == 'image/webp' and raw[8:12]!=b'WEBP'):
            raise Invalid('图片格式错误或超出 256 KB')
        key = hashlib.sha256(raw).hexdigest()
        c.execute('INSERT OR IGNORE INTO gift_media VALUES (?,?,?)', (key,mime,raw))
        return {'image': key}

    def market(self, mid):
        if mid not in self.markets:
            raise Invalid('该集市不存在', 404)
        return self.markets[mid]

    def public(self, c):
        settings = {row['id']: {'grade': row['grade'], 'limit': row['pity_limit'], 'price': row['price']}
                   for row in c.execute('SELECT * FROM market_settings')}
        markets = {mid: settings[mid] for mid in self.markets}
        gifts = [dict(row) for row in c.execute('''
            SELECT id,market,name,icon,grade,stars,gold,stock,description,image,
                   (active=1 AND weight>0) AS drawable,exchange_enabled AS redeemable
            FROM gifts WHERE archived=0 AND (active=1 OR exchange_enabled=1)
            ORDER BY market,instr('CBAS',grade) DESC,name''')]
        copy = {}
        for row in c.execute('SELECT * FROM text_overrides'):
            copy.setdefault(row['scope'], {})[row['key']] = row['value']
        return {'pity': markets, 'gifts': gifts, 'copy': copy, 'board': self.board(c)}

    @staticmethod
    def board(c):
        # Public board positions and workspace availability share the same serial.
        rows = c.execute('''SELECT markets.id, epoch.revision, epoch.serial,settings.games_enabled,
                COALESCE(motion.position,progress.position,0) AS position,
                COALESCE(motion.run,'') AS run, COALESCE(motion.step,0) AS step
            FROM market_settings markets CROSS JOIN board_epoch epoch CROSS JOIN workspace_settings settings
            LEFT JOIN main_account main ON main.slot=1
            LEFT JOIN progress ON progress.player=main.player AND progress.market=markets.id
            LEFT JOIN board_motion motion ON motion.player=main.player AND motion.market=markets.id''').fetchall()
        return {'revision': rows[0]['revision'] if rows else 0, 'serial': rows[0]['serial'] if rows else 0,
                'games_enabled': bool(rows and rows[0]['games_enabled']),
                'markets': {row['id']: {key: row[key] for key in ('position','run','step')} for row in rows}}

    @staticmethod
    def migrate_game_rules(c):
        if c.execute('SELECT 1 FROM game_rules LIMIT 1').fetchone():
            # Append only once. Preserve a closed library and the administrator's custom ordering.
            c.execute('''INSERT OR IGNORE INTO game_rules(game,display_order,enabled,reward,daily_limit)
                         SELECT 'skies',max(display_order)+1,
                         max(enabled) AND (SELECT games_enabled FROM workspace_settings WHERE slot=1),0,0
                         FROM game_rules''')
            return
        old = c.execute('SELECT game_type,market_game,maze_reward,maze_daily_limit FROM workspace_settings WHERE slot=1').fetchone()
        selected = old['market_game'] or old['game_type']
        c.executemany('INSERT INTO game_rules(game,display_order,enabled,reward,daily_limit) VALUES (?,?,?,?,?)', (
            (kind, index, int(kind == selected), old['maze_reward'] if kind == selected else reward,
             old['maze_daily_limit'] if kind == selected else 0)
            for index, (kind, reward) in enumerate(GAME_REWARDS.items())))
        c.execute('''INSERT INTO game_daily_usage(player,day,game,started)
                     SELECT latest.player,latest.day,latest.game,1 FROM (
                        SELECT player,started_day AS day,'maze' AS game FROM maze_runs WHERE skipped=0
                        UNION ALL
                        SELECT player,started_day,game FROM market_game_runs WHERE skipped=0
                     ) latest JOIN maze_daily_usage total USING(player,day) JOIN game_rules USING(game)''')
        if selected in GAME_REWARDS:
            # Only the latest round of each game carries a type. Apply the unassigned
            # part of the old shared allowance for today to the formerly selected game.
            day = datetime.now(BEIJING_TIME).date().isoformat()
            c.execute('''INSERT INTO game_daily_usage(player,day,game,started)
                         SELECT old.player,old.day,?,old.started-coalesce(sum(u.started),0)
                         FROM maze_daily_usage old LEFT JOIN game_daily_usage u USING(player,day)
                         WHERE old.day=? GROUP BY old.player,old.day
                         HAVING old.started>coalesce(sum(u.started),0)
                         ON CONFLICT(player,day,game) DO UPDATE SET started=started+excluded.started''',
                      (selected, day))

    @staticmethod
    def migrate_player_activity(c):
        if c.execute('SELECT activity_since FROM workspace_settings WHERE slot=1').fetchone()[0]:
            return
        # Import only actions whose timestamps are still available in the old records.
        item_events = c.execute('''SELECT player,created,source AS kind,market,name,grade,-exchange_stars AS stars,
                                  -exchange_gold AS gold FROM items WHERE source IN ('draw','exchange')
                            UNION ALL
                            SELECT player,changed,'recycle',market,name,grade,recycle_stars,recycle_gold
                                  FROM items WHERE status='recycled'
                            UNION ALL
                            SELECT player,changed,'ship',market,name,grade,NULL,NULL FROM items WHERE status='pending'
                            UNION ALL
                            SELECT player,created,'prize_request',market,name,'',NULL,NULL FROM prize_requests''')
        c.executemany('''INSERT INTO player_activity(player,created,kind,market,stars,gold,gifts)
                         VALUES (?,?,?,?,?,?,?)''',
                      ((row['player'], row['created'], row['kind'], row['market'], row['stars'], row['gold'],
                        json.dumps([{'name': row['name'], 'grade': row['grade']}], ensure_ascii=False))
                       for row in item_events))
        c.execute('UPDATE workspace_settings SET activity_since=CURRENT_TIMESTAMP WHERE slot=1')

    @staticmethod
    def record_activity(c, player, kind, *, market='', game='', started_day=None, round_id='',
                        quantity=1, stars=None, gold=None, refunded=False, gifts=(), created=None):
        stamp = (created or datetime.now(timezone.utc)).astimezone(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
        c.execute('''INSERT INTO player_activity(player,created,kind,market,game,started_day,round_id,quantity,stars,gold,refunded,gifts)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)''',
                  (player, stamp, kind, market, game, started_day, round_id, quantity, stars, gold,
                   int(refunded), json.dumps(gifts, ensure_ascii=False)))

    @staticmethod
    def game_settings(c, kind=None):
        row = c.execute('''SELECT w.games_enabled,w.maze_region_size,g.game,g.enabled,
                           coalesce(g.reward,w.maze_reward) AS reward,
                           coalesce(g.daily_limit,w.maze_daily_limit) AS daily_limit
                           FROM workspace_settings w LEFT JOIN game_rules g ON g.game=coalesce(
                             ?, (SELECT game FROM game_rules WHERE enabled=1 ORDER BY display_order LIMIT 1))
                           WHERE w.slot=1''', (kind,)).fetchone()
        return {'enabled': bool(row['games_enabled'] and (kind is None or row['enabled'])),
                'type': row['game'] or 'none', 'reward': row['reward'],
                'daily_limit': row['daily_limit'], 'region_size': row['maze_region_size'],
                'day': datetime.now(BEIJING_TIME).date().isoformat()}

    def game_catalog(self, c, day, player=None, include_disabled=False):
        rules = c.execute('''SELECT game,enabled,reward,daily_limit FROM game_rules
                             WHERE enabled=1 OR ? ORDER BY display_order''', (include_disabled,)).fetchall()
        if not player:
            return [dict(rule) for rule in rules]
        starts = dict(c.execute('SELECT game,started FROM game_daily_usage WHERE player=? AND day=?', (player, day)))
        states = {row['game']: dict(row) for row in c.execute('''SELECT game,id,completed,skipped,started_day,reward,best_score
                                                                FROM market_game_runs WHERE player=?''', (player,))}
        states['maze'] = self.maze_status(c, player)
        catalog = []
        for rule in rules:
            kind = rule['game']
            used = starts.get(kind, 0)
            status = states.get(kind)
            active = bool(status and not status['completed'] and not status['skipped'])
            ongoing_today = active and status['started_day'] == day
            catalog.append({**dict(rule), 'round': status, 'used': used,
                            'done': max(0, used - int(ongoing_today)), 'active': active})
        return catalog

    @staticmethod
    def default_difficulty(kind):
        return {key: field['default'] for key, field in GAME_DIFFICULTY[kind].items()}

    def game_difficulty(self, c, kind):
        if kind == 'maze':
            row = c.execute('SELECT maze_region_size FROM workspace_settings WHERE slot=1').fetchone()
            return {'region_size': row['maze_region_size']}
        stored = c.execute('SELECT difficulty FROM game_rules WHERE game=?', (kind,)).fetchone()
        options = json.loads(stored['difficulty'])
        if kind == 'skies' and 'pace' in options:
            options = {'limit': min(100, max(65, round(68000 / options['pace'])))}
        return {**self.default_difficulty(kind), **options}

    def difficulty_override(self, kind, saved, edits):
        fields = GAME_DIFFICULTY[kind]
        if not isinstance(edits, dict) or edits.keys() - fields.keys():
            raise Invalid('请检查游戏难度选项')
        result = saved.copy()
        for key, value in edits.items():
            field = fields[key]
            if type(value) is not int or not field['min'] <= value <= field['max']:
                raise Invalid(f"{field['label']}应在 {field['min']} 至 {field['max']} 之间")
            result[key] = value
        return result

    def save_game_rules(self, c, data):
        previous = self.game_settings(c)
        enabled = number(data, 'games_enabled', 0, 1)
        region_size = (number(data, 'maze_region_size', MIN_REGION_SIZE, MAX_REGION_SIZE)
                       if 'maze_region_size' in data else previous['region_size'])
        reward, limit = previous['reward'], previous['daily_limit']
        if 'game_rules' in data:
            raw = data['game_rules']
            if not isinstance(raw, list) or len(raw) != len(GAME_REWARDS):
                raise Invalid('请提交完整的小游戏设置')
            rules = []
            seen = set()
            for index, entry in enumerate(raw):
                if not isinstance(entry, dict):
                    raise Invalid('小游戏设置无效')
                game = text(entry, 'game', 12)
                if game not in GAME_REWARDS or game in seen:
                    raise Invalid('小游戏无效或重复')
                seen.add(game)
                difficulty = self.game_difficulty(c, game)
                if game == 'maze':
                    difficulty['region_size'] = region_size
                difficulty = self.difficulty_override(game, difficulty, entry.get('difficulty', {}))
                if game == 'maze':
                    region_size = difficulty['region_size']
                rules.append((index, number(entry, 'enabled', 0, 1), 0 if game == 'skies' else number(entry, 'reward'),
                              number(entry, 'daily_limit', 0, 10000),
                              '{}' if game == 'maze' else json.dumps(difficulty), game))
            c.executemany('''UPDATE game_rules SET display_order=?,enabled=?,reward=?,daily_limit=?,difficulty=?
                             WHERE game=?''', rules)
        else:
            # Older admin pages can still save a single game before being refreshed.
            kind = text(data, 'game_type', 12) if 'game_type' in data else previous['type']
            if kind != 'none' and kind not in GAME_REWARDS:
                raise Invalid('请选择有效的小游戏类型')
            if 'game_type' in data:
                if c.execute('SELECT count(*) FROM game_rules WHERE enabled=1').fetchone()[0] > 1:
                    raise Invalid('小游戏设置已升级，请刷新管理页面后再保存。', 409)
                c.execute('UPDATE game_rules SET enabled=(game=?)', (kind,))
            if 'maze_reward' in data:
                reward = number(data, 'maze_reward')
            if 'maze_daily_limit' in data:
                limit = number(data, 'maze_daily_limit', 0, 10000)
            if {'game_type', 'maze_reward', 'maze_daily_limit'} & data.keys():
                c.execute('UPDATE game_rules SET reward=?,daily_limit=? WHERE game=?',
                          (0 if kind == 'skies' else reward, limit, kind))
        selected = c.execute('''SELECT game,reward,daily_limit FROM game_rules WHERE enabled=1
                                ORDER BY display_order LIMIT 1''').fetchone()
        kind = selected['game'] if selected else 'none'
        market_game = kind if kind in ARCADE_GAMES else ''
        c.execute('''UPDATE workspace_settings SET games_enabled=?,game_type=?,market_game=?,maze_reward=?,
                     maze_daily_limit=?,maze_region_size=? WHERE slot=1''',
                  (enabled, 'none' if market_game else kind, market_game, selected['reward'] if selected else reward,
                   selected['daily_limit'] if selected else limit, region_size))
        if enabled != previous['enabled']:
            c.execute('UPDATE board_epoch SET serial=serial+1 WHERE slot=1')

    def maze_config(self, c):
        settings = self.game_settings(c, 'maze')
        if not settings['enabled']:
            raise Invalid('本组的迷宫暂未开放。', 409, 'errMazeUnavailable')
        return settings

    @staticmethod
    def current_maze(c, player):
        row = c.execute('''SELECT id,size,start_cell,exit_cell,passages,reward,completed,started_day,skipped
                           FROM maze_runs WHERE player=?''', (player,)).fetchone()
        return dict(row) if row else None

    @staticmethod
    def maze_status(c, player):
        row = c.execute('SELECT id,completed,skipped,started_day,reward FROM maze_runs WHERE player=?', (player,)).fetchone()
        return dict(row) if row else None

    @staticmethod
    def current_maze_preview(c, operator):
        row = c.execute('''SELECT id,size,start_cell,exit_cell,passages,0 AS reward,completed
                           FROM maze_previews WHERE session=?''', (operator,)).fetchone()
        return {**dict(row), 'preview_difficulty': {'region_size': row['size'] // 2}} if row else None

    @staticmethod
    def new_maze_layout(current, region_size):
        size, start, exit_cell, passages = generate_maze(region_size)
        while current and current['passages'] == passages:
            size, start, exit_cell, passages = generate_maze(region_size)
        return secrets.token_hex(12), size, start, exit_cell, passages

    @staticmethod
    def game_usage(c, player, settings):
        day = settings['day']
        row = c.execute('SELECT started FROM game_daily_usage WHERE player=? AND day=? AND game=?',
                        (player, day, settings['type'])).fetchone()
        return {'day': day, 'used': row['started'] if row else 0, 'limit': settings['daily_limit']}

    def maze_usage(self, c, player, settings=None):
        return self.game_usage(c, player, settings or self.game_settings(c, 'maze'))

    def reserve_game_start(self, c, player, settings, code):
        usage = self.game_usage(c, player, settings)
        if usage['limit'] and usage['used'] >= usage['limit']:
            raise Invalid('今天的开局次数已用完，请明天再来。', 409, code, **usage)
        day = usage['day']
        c.execute('''INSERT INTO game_daily_usage VALUES (?,?,?,1)
                     ON CONFLICT(player,day,game) DO UPDATE SET started=started+1''', (player, day, settings['type']))
        c.execute('''INSERT INTO maze_daily_usage VALUES (?,?,1)
                     ON CONFLICT(player,day) DO UPDATE SET started=started+1''', (player, day))
        return day

    @staticmethod
    def refund_game_start(c, player, day, kind):
        if not day:
            return None
        for table, where, args in (('game_daily_usage', 'player=? AND day=? AND game=?', (player, day, kind)),
                                   ('maze_daily_usage', 'player=? AND day=?', (player, day))):
            changed = c.execute(f'DELETE FROM {table} WHERE {where} AND started=1', args).rowcount
            if not changed:
                changed = c.execute(f'UPDATE {table} SET started=started-1 WHERE {where} AND started>1', args).rowcount
            if not changed and table == 'game_daily_usage':
                return None
        return day

    def start_maze(self, c, player, data):
        began = datetime.now(timezone.utc)
        settings = self.maze_config(c)
        current = self.current_maze(c, player)
        replace = text(data, 'replace', 24, False)
        if current and (not (current['completed'] or current['skipped']) or replace != current['id']):
            return current
        day = self.reserve_game_start(c, player, settings, 'errMazeLimit')
        layout = self.new_maze_layout(current, settings['region_size'])
        c.execute('''INSERT INTO maze_runs(player,id,size,start_cell,exit_cell,passages,reward,started_day)
                     VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(player) DO UPDATE SET id=excluded.id,
                     size=excluded.size,start_cell=excluded.start_cell,exit_cell=excluded.exit_cell,
                     passages=excluded.passages,reward=excluded.reward,started_day=excluded.started_day,completed=0,skipped=0''',
                  (player, *layout, settings['reward'], day))
        self.record_activity(c, player, 'game_start', game='maze', started_day=day, round_id=layout[0], created=began)
        return self.current_maze(c, player)

    @staticmethod
    def check_maze_solution(challenge, data):
        if not challenge or challenge['id'] != text(data, 'id', 24):
            raise Invalid('本局记录已变更。', 409, 'errMazeReplaced')
        if challenge.get('skipped'):
            raise Invalid('管理员已结束本局。', 409, 'errMazeSkipped')
        if not challenge['completed']:
            moves = text(data, 'moves', challenge['size'] ** 2 - 1)
            if not valid_solution(challenge, moves):
                raise Invalid('路线尚未走到出口。', 409, 'errMazePath')

    def finish_maze(self, c, player, data):
        self.maze_config(c)
        challenge = self.current_maze(c, player)
        self.check_maze_solution(challenge, data)
        if not challenge['completed']:
            c.execute('UPDATE maze_runs SET completed=1 WHERE player=?', (player,))
            c.execute('UPDATE players SET stars=stars+? WHERE id=?', (challenge['reward'], player))
            self.record_activity(c, player, 'game_finish', game='maze', started_day=challenge['started_day'],
                                 round_id=challenge['id'], stars=challenge['reward'])
        stars = c.execute('SELECT stars FROM players WHERE id=?', (player,)).fetchone()[0]
        return {'reward': challenge['reward'], 'stars': stars}

    def end_maze(self, c, data):
        round_id = text(data, 'id', 24)
        player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()
        current = self.maze_status(c, player['player']) if player else None
        if not current or current['id'] != round_id or current['completed'] or current['skipped']:
            raise Invalid('这局已结束或已变更，请查看当前迷宫。', 409, 'errMazeReplaced')

        player_id, day = player['player'], current['started_day']
        c.execute('UPDATE maze_runs SET skipped=1 WHERE player=?', (player_id,))
        refunded_day = self.refund_game_start(c, player_id, day, 'maze')
        self.record_activity(c, player_id, 'game_end', game='maze', started_day=day, round_id=round_id,
                             refunded=bool(refunded_day))
        return {'refunded_day': refunded_day}

    def start_maze_preview(self, c, operator, data):
        current = self.current_maze_preview(c, operator)
        replace = text(data, 'replace', 24, False)
        if current and replace != current['id']:
            return current
        difficulty = self.difficulty_override('maze', self.game_difficulty(c, 'maze'), data.get('difficulty', {}))
        layout = self.new_maze_layout(current, difficulty['region_size'])
        c.execute('''INSERT INTO maze_previews(session,id,size,start_cell,exit_cell,passages)
                     VALUES (?,?,?,?,?,?) ON CONFLICT(session) DO UPDATE SET id=excluded.id,
                     size=excluded.size,start_cell=excluded.start_cell,exit_cell=excluded.exit_cell,
                     passages=excluded.passages,completed=0''', (operator, *layout))
        return self.current_maze_preview(c, operator)

    def finish_maze_preview(self, c, operator, data):
        challenge = self.current_maze_preview(c, operator)
        self.check_maze_solution(challenge, data)
        c.execute('UPDATE maze_previews SET completed=1 WHERE session=? AND completed=0', (operator,))
        return {'reward': 0}

    @staticmethod
    def market_game_status(c, player, kind):
        row = c.execute('''SELECT id,completed,skipped,started_day FROM market_game_runs
                           WHERE player=? AND game=?''', (player, kind)).fetchone()
        return dict(row) if row else None

    def current_market_game(self, c, owner, kind, preview=False):
        if preview:
            row = c.execute('''SELECT id,layout,completed,0 AS reward,0 AS skipped,NULL AS started_day
                               FROM market_game_previews WHERE session=? AND game=?''', (owner, kind)).fetchone()
        else:
            row = c.execute('''SELECT id,layout,completed,reward,skipped,started_day,best_score
                               FROM market_game_runs WHERE player=? AND game=?''', (owner, kind)).fetchone()
        if not row:
            return None
        layout = json.loads(row['layout'])
        result = {**dict(row), 'layout': layout}
        if kind == 'skies':
            result['score'] = layout.pop('score', 0)
            # Carry an unfinished run from the old board into the new course without another start.
            if 'rows' in layout:
                result['layout'] = layout = {'limit': 100, 'ticks': 0, 'started_ms': layout['started_ms']}
            layout.setdefault('revives', self.default_difficulty(kind)['revives'])
        if preview:
            result['preview_difficulty'] = layout.pop('preview_difficulty', self.default_difficulty(kind))
        return result

    def start_market_game(self, c, owner, kind, data, settings=None, *, preview=False):
        began = None if preview else datetime.now(timezone.utc)
        current = self.current_market_game(c, owner, kind, preview)
        replace = text(data, 'replace', 24, False)
        if current and (replace != current['id'] or not (preview or current['completed'] or current['skipped'])):
            return current
        difficulty = self.game_difficulty(c, kind)
        if preview:
            difficulty = self.difficulty_override(kind, difficulty, data.get('difficulty', {}))
        day = None if preview else self.reserve_game_start(c, owner, settings, 'errGameLimit')
        round_id = secrets.token_hex(12)
        if kind == 'skies':
            layout = {**difficulty, 'ticks': 0, 'started_ms': int(time.time() * 1000)}
        else:
            layout = generate_market_game(kind, difficulty)
            while current and current['layout'] == layout:
                layout = generate_market_game(kind, difficulty)
        if preview:
            payload = json.dumps({**layout, 'preview_difficulty': difficulty}, separators=(',', ':'))
            c.execute('''INSERT INTO market_game_previews(session,game,id,layout)
                         VALUES (?,?,?,?) ON CONFLICT(session,game) DO UPDATE SET
                         id=excluded.id,layout=excluded.layout,completed=0''', (owner, kind, round_id, payload))
        else:
            payload = json.dumps(layout, separators=(',', ':'))
            c.execute('''INSERT INTO market_game_runs(player,game,id,layout,reward,started_day)
                         VALUES (?,?,?,?,?,?) ON CONFLICT(player,game) DO UPDATE SET
                         id=excluded.id,layout=excluded.layout,reward=excluded.reward,
                         started_day=excluded.started_day,completed=0,skipped=0''',
                      (owner, kind, round_id, payload, settings['reward'], day))
            self.record_activity(c, owner, 'game_start', game=kind, started_day=day, round_id=round_id, created=began)
        return self.current_market_game(c, owner, kind, preview)

    def finish_market_game(self, c, owner, kind, data, *, preview=False):
        current = self.current_market_game(c, owner, kind, preview)
        if not current or current['id'] != text(data, 'id', 24):
            raise Invalid('本局记录已变更。', 409, 'errGameReplaced')
        if current['skipped']:
            raise Invalid('管理员已结束本局。', 409, 'errGameSkipped')
        if kind == 'skies':
            return self.finish_skies(c, owner, current, data.get('solution'), preview)
        if not current['completed']:
            if not valid_market_solution(kind, current['layout'], data.get('solution')):
                raise Invalid('这一局尚未达到通关条件。', 409, 'errGameSolution')
            if preview:
                c.execute('UPDATE market_game_previews SET completed=1 WHERE session=? AND game=?', (owner, kind))
            else:
                c.execute('UPDATE market_game_runs SET completed=1 WHERE player=? AND game=?', (owner, kind))
                c.execute('UPDATE players SET stars=stars+? WHERE id=?', (current['reward'], owner))
                self.record_activity(c, owner, 'game_finish', game=kind, started_day=current['started_day'],
                                     round_id=current['id'], stars=current['reward'])
        result = {'reward': current['reward']}
        if not preview:
            result['stars'] = c.execute('SELECT stars FROM players WHERE id=?', (owner,)).fetchone()[0]
        return result

    def replay_skies(self, layout, trace):
        if not isinstance(trace, dict) or type(trace.get('start')) is not int or not isinstance(trace.get('commands'), list):
            raise Invalid('赛道操作记录无效', 409, 'errGameSolution')
        commands = trace['commands']
        elapsed = 0
        for command in commands:
            if not isinstance(command, list) or len(command) != 4 or any(type(n) is not int for n in command):
                raise Invalid('赛道输入无效', 409, 'errGameSolution')
            frames, x, y, flags = command
            if frames < 1 or max(abs(x), abs(y)) > 100 or not 0 <= flags <= 3:
                raise Invalid('赛道操作越界', 409, 'errGameSolution')
            elapsed += frames
        if elapsed > 1200:
            raise Invalid('单次同步超出范围', 409, 'errGameSolution')
        key = digest(json.dumps([trace['start'], commands], separators=(',', ':')))
        if trace['start'] != layout['ticks']:
            if key == layout.get('last_batch'):
                return
            raise Invalid('进度已在其他页面更新，请刷新。', 409, 'errGameReplaced')
        if not elapsed:
            return
        total = elapsed + layout['ticks']
        if time.time() * 1000 - layout['started_ms'] + 150 < total * 1000 / 60:
            raise Invalid('进度同步过快，请稍后再试。', 409, 'errGameTiming')
        payload = {'commands': commands, 'state': layout.get('state'), 'limit': layout['limit'],
                   'revives': layout['revives']}
        try:
            proc = subprocess.run([str(NODE) if NODE.is_file() else 'node', str(ROOT / 'keyboard_replay.mjs'),
                                   str(self.web / 'keyboard')], input=json.dumps(payload), capture_output=True,
                                  text=True, check=True, timeout=4)
            layout['state'] = json.loads(proc.stdout)
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            raise Invalid('赛道同步暂不可用，请重试。', 503, 'errServer') from exc
        layout.update(ticks=total, last_batch=key)

    def checkpoint_skies(self, c, owner, data, preview):
        current = self.current_market_game(c, owner, 'skies', preview)
        if not current or current['id'] != data.get('id') or current['completed'] or current['skipped']:
            raise Invalid('本局已变更，请重新进入。', 409, 'errGameReplaced')
        layout = current['layout']
        self.replay_skies(layout, data.get('solution'))
        if preview:
            layout['preview_difficulty'] = current['preview_difficulty']
            c.execute("UPDATE market_game_previews SET layout=? WHERE session=? AND game='skies'",
                      (json.dumps(layout), owner))
        else:
            c.execute("UPDATE market_game_runs SET layout=? WHERE player=? AND game='skies'",
                      (json.dumps(layout), owner))
        return {'ticks': layout['ticks']}

    def finish_skies(self, c, owner, current, trace, preview):
        layout = current['layout']
        if not current['completed']:
            self.replay_skies(layout, trace)
            score = layout.get('state', {}).get('speed', 0)
            layout.pop('state', None)
            current['score'] = score
            layout['score'] = score
            if preview:
                layout['preview_difficulty'] = current['preview_difficulty']
                c.execute("""UPDATE market_game_previews SET completed=1,layout=?
                             WHERE session=? AND game='skies' AND id=?""",
                          (json.dumps(layout), owner, current['id']))
            else:
                reward = max(0, score - current['best_score'])
                current['best_score'] += reward
                current['reward'] = reward
                c.execute("""UPDATE market_game_runs SET completed=1,layout=?,reward=?,best_score=?
                             WHERE player=? AND game='skies' AND id=?""",
                          (json.dumps(layout), reward, current['best_score'], owner, current['id']))
                c.execute('UPDATE players SET stars=stars+? WHERE id=?', (reward, owner))
                self.record_activity(c, owner, 'game_finish', game='skies', started_day=current['started_day'],
                                     round_id=current['id'], stars=reward)
        result = {'score': current['score'], 'reward': current['reward']}
        if not preview:
            result['best_score'] = current['best_score']
            result['stars'] = c.execute('SELECT stars FROM players WHERE id=?', (owner,)).fetchone()[0]
        return result

    def reset_skies_best(self, c, data):
        round_id = text(data, 'id', 24)
        expected = number(data, 'best_score', 1)
        # Only clear the record the administrator actually confirmed.
        updated = c.execute("""UPDATE market_game_runs SET best_score=0
                               WHERE game='skies' AND player=(SELECT player FROM main_account WHERE slot=1)
                               AND id=? AND best_score=?""", (round_id, expected))
        if updated.rowcount != 1:
            raise Invalid('本局或历史最高分已变更，请刷新后重新确认。', 409, 'errGameReplaced')
        return {'best_score': 0}

    def end_market_game(self, c, data):
        kind, round_id = text(data, 'game', 12), text(data, 'id', 24)
        if kind not in ARCADE_GAMES:
            raise Invalid('请选择有效的小游戏')
        player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()
        current = self.market_game_status(c, player['player'], kind) if player else None
        if not current or current['id'] != round_id or current['completed'] or current['skipped']:
            raise Invalid('这局已结束或已变更，请查看当前游戏。', 409, 'errGameReplaced')
        c.execute('UPDATE market_game_runs SET skipped=1 WHERE player=? AND game=?', (player['player'], kind))
        refunded_day = self.refund_game_start(c, player['player'], current['started_day'], kind)
        self.record_activity(c, player['player'], 'game_end', game=kind, started_day=current['started_day'],
                             round_id=round_id, refunded=bool(refunded_day))
        return {'refunded_day': refunded_day}

    def board_step(self, c, player, data):
        mid = text(data, 'market', 25)
        self.market(mid)
        run, step = text(data, 'run', 48), number(data, 'step', 1, 60)
        row = c.execute('SELECT * FROM board_motion WHERE player=? AND market=?', (player, mid)).fetchone()
        if not row or row['run'] != run or step > row['length'] or step > row['step'] + 1:
            raise Invalid('棋盘位置已更新，请刷新后继续', 409, 'errBoardChanged')
        if step == row['step'] + 1:
            position = json.loads(row['route'])[step-1]
            c.execute('UPDATE board_motion SET position=?,step=? WHERE player=? AND market=?',
                      (position, step, player, mid))
            c.execute('UPDATE board_epoch SET serial=serial+1 WHERE slot=1')
        return self.board(c)

    def batch_items(self, c, player, data):
        action = text(data, 'action', 10)
        if action not in ('exchange','recycle','ship','cancel'):
            raise Invalid('无效的批量操作')
        key = 'gift' if action == 'exchange' else 'item'
        changes = [self.apply_item_change(c, player, action, {**data, key: uid})
                   for uid in selected_ids(data, 80 if key == 'gift' else 40)]
        self.record_item_changes(c, player, action, changes)
        return {}

    def set_account(self, c, data):
        username, salt, hashed = self.credentials(data, unrestricted=True)
        existing = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()
        if existing:
            player = existing['player']
        else:
            players = c.execute('SELECT id FROM players ORDER BY rowid').fetchall()
            if len(players) > 1:
                player = text(data, 'player', 32, False)
                if not any(row['id'] == player for row in players):
                    raise Invalid('已有多个历史账户，需要指定要绑定的原账户', 409)
            elif players:
                player = players[0]['id']
            else:
                player = secrets.token_hex(10)
                c.execute('INSERT INTO players VALUES (?,?,?,?,?)',
                          (player, digest(secrets.token_urlsafe(32)), '主角', 3360, 0))
        c.execute('''INSERT INTO main_account VALUES (1,?,?,?,?) ON CONFLICT(slot)
                     DO UPDATE SET username=excluded.username,salt=excluded.salt,password_hash=excluded.password_hash''',
                  (player, username, salt, hashed))
        c.execute('DELETE FROM main_sessions')

    def login(self, c, data):
        token, account = self.authenticate(c, data, 'player', 'main_account', 'main_sessions')
        self.record_activity(c, account['player'], 'login')
        return {'token': token, 'state': self.state(c, account['player'])}

    def player(self, c, token):
        row = c.execute('''SELECT main_account.player FROM main_account CROSS JOIN main_sessions
                           WHERE slot=1 AND main_sessions.secret=? AND main_sessions.expires>?''',
                        (digest(token), int(time.time()))).fetchone() if token else None
        if not row:
            raise Invalid('请用主角账号登录', 401, 'errNeedLogin')
        return row['player']

    @staticmethod
    def recycle_value(item):
        defaults = (RECYCLE_STARS, RECYCLE_GOLD)
        if item['status'] == 'recycled':
            return tuple(value if value is not None else default
                         for value, default in zip((item[key] for key in RECYCLE_FIELDS), defaults))
        configured = tuple(value if value is not None else default
                           for value, default in zip((item['configured_'+key] for key in RECYCLE_FIELDS), defaults))
        paid = (item['exchange_stars'], item['exchange_gold'])
        if item['source'] != 'exchange' or None in paid:
            return configured
        # Never refund more of either currency than was paid, or allow a zero-cost exchange loop.
        stars, gold = map(min, configured, paid)
        if (stars, gold) == paid:
            return (stars-1, gold) if stars else (stars, max(0, gold-1))
        return stars, gold

    def state(self, c, player):
        wallet = c.execute('SELECT id,name,stars,gold FROM players WHERE id=?', (player,)).fetchone()
        progress = {row['market']: dict(row) for row in c.execute('''
            SELECT market,total,position,pity FROM progress WHERE player=?''', (player,))}
        items = [dict(row) for row in c.execute(f'''SELECT items.id,gift,items.market,items.name,items.icon,items.grade,
            source,status,carrier,tracking,created,changed,items.description,items.image,exchange_stars,exchange_gold,
            items.recycle_stars,items.recycle_gold, {RECYCLE_QUOTE_COLUMNS}
            FROM items LEFT JOIN gifts ON gifts.id=items.gift WHERE items.player=?
            ORDER BY items.created DESC,items.rowid DESC''', (player,))]
        for item in items:
            item['recycle_stars'], item['recycle_gold'] = self.recycle_value(item)
            for key in RECYCLE_FIELDS:
                item.pop('configured_'+key)
        motions = {row['market']: {'run': row['run'], 'step': row['step'], 'route': json.loads(row['route'])}
                   for row in c.execute('SELECT * FROM board_motion WHERE player=? AND step<length', (player,))}
        return {'wallet': dict(wallet), 'progress': progress, 'items': items, 'motions': motions, **self.public(c)}

    def award(self, c, player, gift, source):
        uid = secrets.token_hex(12)
        exchange = source == 'exchange'
        availability = 'exchange_enabled' if exchange else 'active'
        changed = c.execute(f'UPDATE gifts SET stock=stock-1 WHERE id=? AND {availability}=1 AND archived=0 AND stock>0',
                            (gift['id'],))
        if not changed.rowcount:
            raise Invalid('这件礼物库存不足', 409, 'errGiftStock')
        cost = (gift['stars'],gift['gold']) if exchange else (None,None)
        c.execute('''INSERT INTO items(id,player,gift,market,name,icon,grade,source,description,image,exchange_stars,exchange_gold)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)''',
                  (uid, player, gift['id'], gift['market'], gift['name'], gift['icon'], gift['grade'], source,
                   gift['description'], gift['image'], *cost))
        return {'id': uid, **{key: gift[key] for key in ('name', 'icon', 'grade', 'market', 'description', 'image')}}

    def draw(self, c, player, data):
        mid = text(data, 'market', 25)
        track = self.market(mid)['track']
        count = number(data, 'count', 1, 10)
        if count not in (1, 10):
            raise Invalid('可选择单掷或十连')
        tracked_movement = data.get('record_movement') is True
        if c.execute('SELECT 1 FROM board_motion WHERE player=? AND market=? AND step<length', (player, mid)).fetchone():
            raise Invalid('上一轮棋盘移动尚未完成，请稍候', 409, 'errMotionPending')
        settings = c.execute('SELECT grade,pity_limit,price FROM market_settings WHERE id=?', (mid,)).fetchone()
        cost = settings['price'] * count
        if 'cost' in data and (type(data['cost']) is not int or data['cost'] != cost):
            raise Invalid('抽奖费用已更新，请确认新价格后再掷骰。', 409, 'errDrawPriceChanged')
        if not c.execute('UPDATE players SET stars=stars-? WHERE id=? AND stars>=?', (cost, player, cost)).rowcount:
            raise Invalid('星砂不足', 409, 'errFunds')
        row = c.execute('SELECT total,position,pity FROM progress WHERE player=? AND market=?', (player, mid)).fetchone()
        total, position, pity = tuple(row) if row else (0, 0, 0)
        rates = self.rates(c, mid)
        plans, route = [], []
        start = position
        for _ in range(count):
            die = secrets.randbelow(6) + 1
            route.extend((position+step) % len(track) for step in range(1, die+1))
            target = route[-1]
            available = {}
            for gift in c.execute('''SELECT * FROM gifts WHERE market=?
                                      AND active=1 AND archived=0 AND stock>0 AND weight>0 ORDER BY id''', (mid,)):
                available.setdefault(gift['grade'], []).append(gift)
            guarantee = settings['grade'] if pity + 1 >= settings['pity_limit'] else None
            choices = self.grade_options(rates, available, guarantee)
            if not choices:
                if guarantee:
                    raise Invalid(f'{guarantee} 级保底奖池暂时缺货，这轮未扣除星砂',
                                  409, 'errPoolStock', grade=guarantee)
                raise Invalid('当前奖池暂无可抽取礼物，这轮未扣除星砂', 409, 'errNoDraw')
            grade = self.weighted(choices, choices.__getitem__)
            options = available[grade]
            gift = self.weighted(options, lambda candidate: candidate['weight'])
            total += 1
            pity = 0 if GRADES.index(grade) >= GRADES.index(settings['grade']) else pity+1
            plans.append({'roll': {'die': die, **self.award(c, player, gift, 'draw')},
                          'start': position, 'target': target, 'count': total, 'pity': pity,
                          'pool': [{key: g[key] for key in ('name', 'icon', 'image')} for g in options]})
            position = target
        c.execute('''INSERT INTO progress VALUES (?,?,?,?,?) ON CONFLICT(player,market)
                     DO UPDATE SET total=excluded.total,position=excluded.position,pity=excluded.pity''',
                  (player, mid, total, position, pity))
        run = secrets.token_hex(12)
        c.execute('''INSERT INTO board_motion VALUES (?,?,?,?,?,?,?) ON CONFLICT(player,market)
                     DO UPDATE SET run=excluded.run,position=excluded.position,step=excluded.step,
                                   route=excluded.route,length=excluded.length''',
                  (player, mid, run, start if tracked_movement else position,
                   0 if tracked_movement else len(route), json.dumps(route), len(route)))
        c.execute('UPDATE board_epoch SET serial=serial+1 WHERE slot=1')
        self.record_activity(c, player, 'draw', market=mid, quantity=count, stars=-cost,
                             gifts=[{key: plan['roll'][key] for key in ('name', 'grade')} for plan in plans])
        return {'plans': plans, 'run': run}

    def change_item(self, c, player, action, data):
        change = self.apply_item_change(c, player, action, data)
        self.record_item_changes(c, player, action, [change])
        return {}

    def record_item_changes(self, c, player, action, changes):
        markets = {}
        for market, name, grade, stars, gold in changes:
            markets.setdefault(market, []).append(({'name': name, 'grade': grade}, stars, gold))
        for market, entries in markets.items():
            gifts, stars, gold = zip(*entries)
            self.record_activity(c, player, action, market=market, quantity=len(entries),
                                 stars=sum(stars), gold=sum(gold), gifts=gifts)

    def apply_item_change(self, c, player, action, data):
        if action == 'exchange':
            gift = c.execute('SELECT * FROM gifts WHERE id=? AND exchange_enabled=1 AND archived=0',
                             (text(data, 'gift', 80),)).fetchone()
            if not gift or not (gift['stars'] or gift['gold']):
                raise Invalid('此礼物暂不可兑换', 409, 'errNoExchange')
            cost = gift['stars'], gift['gold']
            if 'prices' in data:
                prices = data['prices']
                if not isinstance(prices, dict) or prices.get(gift['id']) != list(cost):
                    raise Invalid('兑换价格已更新，请确认新价格后再兑换', 409, 'errExchangeChanged')
            if not c.execute('''UPDATE players SET stars=stars-?,gold=gold-? WHERE id=?
                                AND stars>=? AND gold>=?''', (*cost, player, *cost)).rowcount:
                raise Invalid('星砂或金币余额不足', 409, 'errExchangeFunds')
            self.award(c, player, gift, 'exchange')
            return gift['market'], gift['name'], gift['grade'], -cost[0], -cost[1]
        uid = text(data, 'item', 40)
        item = c.execute(f'''SELECT items.*, {RECYCLE_QUOTE_COLUMNS} FROM items
                             LEFT JOIN gifts ON gifts.id=items.gift WHERE items.id=? AND items.player=?''', (uid, player)).fetchone()
        if not item:
            raise Invalid('找不到这件礼物', 404, 'errMissingItem')
        stars = gold = 0
        if action == 'cancel' and item['status'] == 'pending':
            c.execute('''UPDATE items SET status='held',recipient=NULL,phone=NULL,address=NULL,
                         changed=CURRENT_TIMESTAMP WHERE id=?''', (uid,))
        elif action == 'recycle' and item['status'] == 'held':
            stars, gold = self.recycle_value(item)
            if 'prices' in data and (not isinstance(data['prices'], dict) or data['prices'].get(uid) != [stars, gold]):
                raise Invalid('回收价格已更新，请确认新金额后再回收。', 409, 'errRecycleChanged')
            c.execute('''UPDATE items SET status='recycled',recycle_stars=?,recycle_gold=?,
                         changed=CURRENT_TIMESTAMP WHERE id=?''', (stars, gold, uid))
            c.execute('UPDATE players SET stars=stars+?,gold=gold+? WHERE id=?', (stars, gold, player))
            c.execute('UPDATE gifts SET stock=stock+1 WHERE id=?', (item['gift'],))
        elif action == 'ship' and item['status'] == 'held':
            address = (text(data, 'recipient', 80), text(data, 'phone', 32), text(data, 'address', 250))
            c.execute('''UPDATE items SET status='pending',recipient=?,phone=?,address=?,
                         changed=CURRENT_TIMESTAMP WHERE id=?''', (*address, uid))
        else:
            raise Invalid('这件礼物的状态已变更，请刷新记录', 409, 'errChanged')
        return item['market'], item['name'], item['grade'], stars, gold

    @staticmethod
    def prize_requests(c, player):
        return [dict(row) for row in c.execute('''SELECT id,market,name,description,status,reply,created,reviewed
                    FROM prize_requests WHERE player=? ORDER BY created DESC,rowid DESC''', (player,))]

    def submit_prize_request(self, c, player, data):
        market = text(data, 'market', 25)
        self.market(market)
        name = text(data, 'name', 80)
        description = text(data, 'description', 500, False)
        uid = secrets.token_hex(12)
        c.execute('INSERT INTO prize_requests(id,player,market,name,description) VALUES (?,?,?,?,?)',
                  (uid, player, market, name, description))
        self.record_activity(c, player, 'prize_request', market=market, gifts=[{'name': name, 'grade': ''}])
        return {'id': uid}

    @staticmethod
    def review_prize_request(c, data):
        uid, status = text(data, 'id', 24), text(data, 'status', 10)
        if status not in ('approved', 'rejected'):
            raise Invalid('请选择批准或驳回')
        reply = text(data, 'reply', 500, False)
        changed = c.execute('''UPDATE prize_requests SET status=?,reply=?,reviewed=CURRENT_TIMESTAMP
                    WHERE id=? AND status='pending' AND player=(SELECT player FROM main_account WHERE slot=1)''',
                            (status, reply, uid))
        if not changed.rowcount:
            raise Invalid('该申请已处理或已清除，请查看最新记录。', 409)

    def reset_player(self, c, data):
        if data.get('confirm') != '重置' or data.get('mode') not in ('defaults','keep'):
            raise Invalid('请选择重置方式，并输入“重置”确认')
        player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()
        if not player:
            raise Invalid('请先设置主角账号', 404)
        uid = player['player']
        for table in ('items','requests','progress','board_motion','prize_requests','maze_runs',
                      'market_game_runs','maze_daily_usage','game_daily_usage','player_activity'):
            c.execute(f'DELETE FROM {table} WHERE player=?', (uid,))
        c.execute('UPDATE players SET stars=0,gold=0 WHERE id=?', (uid,))
        if data['mode'] == 'defaults':
            self.seed_gifts(c,restore=True)
        c.execute('UPDATE board_epoch SET revision=revision+1,serial=serial+1 WHERE slot=1')

    def batch_gifts(self, c, data):
        mid = text(data, 'market', 25)
        self.market(mid)
        action = text(data, 'action', 15)
        ids = selected_ids(data, 80)
        presets = {
            'exchange-on': {'exchange_enabled': 1}, 'exchange-off': {'exchange_enabled': 0},
            'on': {'active': 1}, 'off': {'active': 0}, 'remove': {'active': 0, 'archived': 1},
        }
        if action == 'edit':
            raw = data.get('changes')
            if not isinstance(raw, dict) or not raw or raw.keys() - set(BATCH_GIFT_FIELDS):
                raise Invalid('请选择需要批量修改的字段')
            changes = {key: self.gift_field_value(raw, key) for key in raw}
        elif action in presets:
            if action == 'remove' and data.get('confirmed') is not True:
                raise Invalid('请确认从奖池移除所选奖品')
            changes = presets[action]
        else:
            raise Invalid('请先选择一个批量操作')

        expected_stock = data.get('old_stock') if 'stock' in changes else None
        if 'stock' in changes and (not isinstance(expected_stock, dict) or set(expected_stock) != set(ids)):
            raise Invalid('请刷新奖品列表后再批量修改库存')
        # All selections are checked in this workspace and market before the first write.
        for uid in ids:
            gift = c.execute('SELECT * FROM gifts WHERE id=? AND market=? AND archived=0',
                             (uid,mid)).fetchone()
            if not gift:
                raise Invalid('选中的奖品已变更，请刷新后台',409)
            if expected_stock is not None and gift['stock'] != number(expected_stock, uid):
                raise Invalid(f'「{gift["name"]}」的库存已变更，请刷新奖品列表后再试。',409)
            if changes.keys() & set(PRICE_FIELDS):
                self.check_gift_prices({**gift, **changes})
        self.update_gifts(c,mid,ids,changes)

    @staticmethod
    def gift_field_value(data, key):
        if key == 'grade':
            grade = text(data,'grade',1)
            if grade not in GRADES:
                raise Invalid('礼品等级无效')
            return grade
        return number(data,key,0,1 if key in ('active','exchange_enabled') else 1_000_000)

    @staticmethod
    def update_gifts(c, mid, ids, changes):
        fields = ','.join(f'{key}=?' for key in changes)
        c.executemany(f'UPDATE gifts SET {fields} WHERE id=? AND market=? AND archived=0',
                      ((*changes.values(),uid,mid) for uid in ids))

    @staticmethod
    def check_gift_prices(gift):
        if not gift['exchange_enabled']:
            return
        cost = (gift['stars'], gift['gold'])
        name = gift['name']
        if not any(cost):
            raise Invalid(f'「{name}」兑换已开放，请至少为星砂或金币填写一个大于 0 的价格。也可以先关闭兑换。')
        if cost == (gift['recycle_stars'], gift['recycle_gold']):
            raise Invalid(f'「{name}」的兑换价格和回收金额相同，请至少调整一个币种。')

    @staticmethod
    def mark_shipped(c, uid, carrier, tracking):
        if not c.execute('''UPDATE items SET status='shipped',carrier=?,tracking=?,recipient=NULL,
                            phone=NULL,address=NULL,changed=CURRENT_TIMESTAMP
                            WHERE id=? AND status='pending' ''', (carrier, tracking, uid)).rowcount:
            raise Invalid('该订单已处理或已取消', 409)

    def batch_ship(self, c, data):
        ids = selected_ids(data, 40)
        carrier, tracking = text(data, 'carrier', 60), text(data, 'tracking', 100)
        addresses = set()
        for uid in ids:
            row = c.execute("SELECT recipient,phone,address FROM items WHERE id=? AND status='pending'", (uid,)).fetchone()
            if not row:
                raise Invalid('选中的申请已变更，请刷新后台', 409)
            addresses.add(tuple(row))
        if len(addresses) != 1:
            raise Invalid('同包发货的奖品必须使用相同的收件人、电话和地址', 409)
        for uid in ids:
            self.mark_shipped(c, uid, carrier, tracking)

    def admin_item_history(self, c, data):
        page = number(data, 'page', 1)
        market = text(data, 'market', 25, False)
        source = text(data, 'source', 10, False)
        status = text(data, 'status', 10, False)
        query = text(data, 'query', 80, False)
        start = history_date(data, 'from_date')
        end = history_date(data, 'to_date')
        daily_end = history_date(data, 'daily_end') or datetime.now(BEIJING_TIME).date()
        if start and end and start > end:
            raise Invalid('起始日期不能晚于结束日期')
        if market:
            self.market(market)
        if source not in ('', 'draw', 'exchange') or status not in ('', 'held', 'recycled', 'pending', 'shipped'):
            raise Invalid('请选择有效的奖品来源和处理状态')
        clauses = ['player=(SELECT player FROM main_account WHERE slot=1)']
        params = []
        for key, value in (('market', market), ('source', source), ('status', status)):
            if value:
                clauses.append(f'{key}=?')
                params.append(value)
        if query:
            clauses.append('instr(lower(name), lower(?))>0')
            params.append(query)
        if start:
            clauses.append("created>=datetime(?,'-8 hours')")
            params.append(start.isoformat())
        if end:
            clauses.append("created<datetime(?,'-8 hours','+1 day')")
            params.append(end.isoformat())
        where = ' AND '.join(clauses)
        size = 24
        count = c.execute(f'SELECT count(*) FROM items WHERE {where}', params).fetchone()[0]
        pages = max(1, (count + size - 1) // size)
        page = min(page, pages)
        items = c.execute(f'''SELECT id,market,name,icon,grade,description,image,source,status,created,changed,
                              exchange_stars,exchange_gold,recycle_stars,recycle_gold
                              FROM items WHERE {where} ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?''',
                          (*params, size, (page - 1) * size))
        return {'items': [dict(item) for item in items], 'count': count, 'page': page, 'pages': pages,
                'daily_draws': self.admin_daily_draws(c, daily_end), 'daily_end': daily_end.isoformat(),
                'pity_progress': [dict(row) for row in c.execute('''SELECT m.id AS market,m.grade,m.pity_limit AS goal,
                    COALESCE(p.pity,0) AS progress,COALESCE(p.total,0) AS total
                    FROM market_settings m LEFT JOIN progress p ON p.market=m.id
                    AND p.player=(SELECT player FROM main_account WHERE slot=1)''')]}

    @staticmethod
    def admin_daily_draws(c, end):
        first = max(1, end.toordinal() - 6)
        days = [date.fromordinal(ordinal).isoformat() for ordinal in range(first, end.toordinal() + 1)]
        # Each awarded draw appends one item. China's local day boundary is 16:00 UTC.
        counts = dict(c.execute('''SELECT date(created,'+8 hours') AS day,count(*) FROM items
                   WHERE player=(SELECT player FROM main_account WHERE slot=1) AND source='draw'
                   AND created>=datetime(?,'-8 hours') AND created<datetime(?,'-8 hours','+1 day')
                   GROUP BY day''', (days[0], days[-1])).fetchall())
        return [{'day': day, 'count': counts.get(day, 0)} for day in days]

    def player_game_activity(self, c, player, start, end, game=''):
        order = [row['game'] for row in c.execute('SELECT game FROM game_rules ORDER BY display_order')
                 if not game or row['game'] == game]
        fields = ('started', 'finished', 'ended', 'counted', 'stars')
        rows = {}

        def day_game(day, kind):
            return rows.setdefault((day, kind), dict.fromkeys((*fields, 'logged', 'returned', 'active'), 0))

        for row in c.execute('''SELECT day,game,started FROM game_daily_usage
                                WHERE player=? AND day BETWEEN ? AND ? AND (?='' OR game=?)''',
                             (player, start, end, game, game)):
            day_game(row['day'], row['game'])['counted'] = row['started']
        if not game:
            for row in c.execute('''SELECT legacy.day,legacy.started-coalesce(sum(usage.started),0) AS unmatched
                                    FROM maze_daily_usage legacy LEFT JOIN game_daily_usage usage USING(player,day)
                                    WHERE legacy.player=? AND legacy.day BETWEEN ? AND ? GROUP BY legacy.day
                                    HAVING legacy.started>coalesce(sum(usage.started),0)''', (player, start, end)):
                day_game(row['day'], 'legacy')['counted'] = row['unmatched']
                if 'legacy' not in order:
                    order.append('legacy')
        for row in c.execute('''SELECT started_day,game,
                                sum(kind='game_start') AS logged,sum(kind='game_finish') AS finished,
                                sum(kind='game_end') AS ended,sum(refunded) AS returned,coalesce(sum(stars),0) AS stars
                                FROM player_activity WHERE player=? AND started_day BETWEEN ? AND ?
                                AND game<>'' AND (?='' OR game=?) GROUP BY started_day,game''',
                             (player, start, end, game, game)):
            day_game(row['started_day'], row['game']).update({key: row[key] for key in ('logged','finished','ended','returned','stars')})

        # Older storage retained only the most recent round per game.
        latest = c.execute('''SELECT id,started_day,'maze' AS game,completed,skipped,reward FROM maze_runs WHERE player=?
                              UNION ALL
                              SELECT id,started_day,game,completed,skipped,reward FROM market_game_runs WHERE player=?''',
                           (player, player))
        for row in latest:
            day, kind = row['started_day'], row['game']
            if kind not in order or not day or not start <= day <= end:
                continue
            entry = day_game(day, kind)
            if not (row['completed'] or row['skipped']):
                entry['active'] = 1
                continue
            status = 'game_finish' if row['completed'] else 'game_end'
            recorded = c.execute('''SELECT 1 FROM player_activity WHERE player=? AND started_day=? AND game=?
                                    AND round_id=? AND kind=?''', (player, day, kind, row['id'], status)).fetchone()
            if not recorded:
                entry['finished' if row['completed'] else 'ended'] += 1
                if row['completed']:
                    entry['stars'] += row['reward']
        games = {kind: dict.fromkeys(fields, 0) for kind in order}
        days = {}
        for (day, kind), entry in rows.items():
            if kind not in games:
                continue
            entry['started'] = max(entry['counted'] + entry['returned'], entry['logged'],
                                   entry['finished'] + entry['ended'] + entry['active'])
            daily = days.setdefault(day, dict.fromkeys(fields, 0))
            for field in fields:
                games[kind][field] += entry[field]
                daily[field] += entry[field]
        return ([{'game': kind, **stats} for kind, stats in games.items()],
                [{'day': day, **days[day]} for day in sorted(days, reverse=True)])

    def admin_player_activity(self, c, data):
        today = datetime.now(BEIJING_TIME).date()
        end = history_date(data, 'to_date') or today
        start = history_date(data, 'from_date') or date.fromordinal(max(1, end.toordinal() - 6))
        if start > end:
            raise Invalid('起始日期不能晚于结束日期')
        start, end = start.isoformat(), end.isoformat()
        kind = text(data, 'kind', 18, False)
        market = text(data, 'market', 25, False)
        game = text(data, 'game', 12, False)
        search = text(data, 'query', 80, False)
        if (kind and kind not in ACTIVITY_KINDS) or (game and game not in GAME_REWARDS):
            raise Invalid('请选择有效的操作类型或小游戏')
        if market:
            self.market(market)
        page = number({'page': data.get('page', 1)}, 'page', 1)
        account = c.execute('''SELECT p.id,p.name,p.stars,p.gold FROM players p
                               JOIN main_account a ON a.player=p.id WHERE a.slot=1''').fetchone()
        player = account['id'] if account else ''
        where = "player=? AND created>=datetime(?,'-8 hours') AND created<datetime(?,'+16 hours')"
        params = [player, start, end]
        totals = [dict(row) for row in c.execute(f'''SELECT kind,sum(quantity) AS quantity
                                                    FROM player_activity WHERE {where} GROUP BY kind''', params)]
        for key, value in (('kind', kind), ('market', market), ('game', game)):
            if value:
                where += f' AND {key}=?'
                params.append(value)
        if search:
            where += ' AND instr(lower(gifts),lower(?))>0'
            params.append(search)
        size = 25
        count = c.execute(f'SELECT count(*) FROM player_activity WHERE {where}', params).fetchone()[0]
        pages = max(1, (count + size - 1) // size)
        page = min(page, pages)
        events = [{**dict(row), 'gifts': json.loads(row['gifts'])}
                  for row in c.execute(f'''SELECT id,created,kind,market,game,started_day,quantity,stars,gold,refunded,gifts
                                          FROM player_activity WHERE {where} ORDER BY created DESC,id DESC LIMIT ? OFFSET ?''',
                                       (*params, size, (page - 1) * size))]
        games, days = self.player_game_activity(c, player, start, end, game)
        today_text = today.isoformat()
        if not game and start <= today_text <= end:
            today_games = next((entry for entry in days if entry['day'] == today_text), {})
        else:
            _, current_day = self.player_game_activity(c, player, today_text, today_text)
            today_games = current_day[0] if current_day else {}
        inventory = dict(c.execute('SELECT status,count(*) FROM items WHERE player=? GROUP BY status', (player,)))
        presence = c.execute('''SELECT max(CASE WHEN kind='login' THEN created END) AS last_login,
                                max(CASE WHEN kind<>'game_end' THEN created END) AS last_activity
                                FROM player_activity WHERE player=?''', (player,)).fetchone()
        positions = self.board(c)['markets'] if account else {}
        since = c.execute('SELECT activity_since FROM workspace_settings WHERE slot=1').fetchone()[0]
        return {'account': dict(account) if account else None, 'presence': dict(presence), 'positions': positions,
                'from_date': start, 'to_date': end, 'today': today_text, 'activity_since': since,
                'today_games': today_games, 'inventory': inventory,
                'games': games, 'days': days, 'totals': totals, 'events': events,
                'count': count, 'page': page, 'pages': pages}

    def admin(self, c, action, data):
        if action == 'list':
            account = c.execute('''SELECT username,players.id,players.name,stars,gold FROM main_account
                                    JOIN players ON player=players.id WHERE slot=1''').fetchone()
            public = self.public(c)
            games = self.game_settings(c)
            rules = self.game_catalog(c, games['day'], account['id'] if account else None, include_disabled=True)
            activity, _ = self.player_game_activity(c, account['id'] if account else '', games['day'], games['day'])
            game_totals = {entry['game']: entry for entry in activity}
            for rule in rules:
                rule['difficulty'] = self.game_difficulty(c, rule['game'])
                rule['started_today'] = game_totals[rule['game']]['started']
                rule['finished_today'] = game_totals[rule['game']]['finished']
            maze = self.maze_status(c, account['id']) if account else None
            active = [dict(row) for row in c.execute('''SELECT game,id,started_day FROM market_game_runs
                      WHERE player=? AND completed=0 AND skipped=0 ORDER BY started_day,game''', (account['id'],))] if account else []
            return {'pity': public['pity'], 'copy': public['copy'], 'games_enabled': games['enabled'],
                    'game_type': games['type'], 'maze_reward': games['reward'],
                    'maze_daily_limit': games['daily_limit'], 'maze_region_size': games['region_size'],
                    'maze_region_bounds': {'min': MIN_REGION_SIZE, 'max': MAX_REGION_SIZE},
                    'maze_today_used': sum(rule.get('used', 0) for rule in rules),
                    'game_rules': rules, 'game_difficulty_fields': GAME_DIFFICULTY,
                    'maze_active': maze if maze and not (maze['completed'] or maze['skipped']) else None,
                    'market_games_active': active,
                    'odds': {mid: self.rates(c, mid) for mid in self.markets},
                    'operator': c.execute('SELECT username FROM admin_account WHERE slot=1').fetchone()['username'],
                    'gifts': [dict(r) for r in c.execute("SELECT * FROM gifts WHERE archived=0 ORDER BY market,instr('CBAS',grade) DESC,name")],
                    'account': dict(account) if account else None,
                    'prize_requests': self.prize_requests(c, account['id']) if account else [],
                    'redemptions': [dict(r) for r in c.execute('''SELECT items.id,market,name,icon,image,grade,status,created,
                        exchange_stars,exchange_gold,carrier,tracking FROM items JOIN main_account ON items.player=main_account.player
                        WHERE main_account.slot=1 AND source='exchange' ORDER BY created DESC,items.rowid DESC''')],
                    'shipping': [dict(r) for r in c.execute('''SELECT items.*,players.name AS player_name FROM items
                        JOIN players ON items.player=players.id WHERE status IN ('pending','shipped')
                        ORDER BY status,changed DESC''')]}
        if action == 'account':
            self.set_account(c, data)
            if 'name' in data:
                c.execute('UPDATE players SET name=? WHERE id=(SELECT player FROM main_account WHERE slot=1)', (text(data,'name',48),))
        elif action == 'nickname':
            if not c.execute('UPDATE players SET name=? WHERE id=(SELECT player FROM main_account WHERE slot=1)',
                             (text(data, 'name', 48),)).rowcount:
                raise Invalid('请先设置主角账号', 404)
        elif action == 'credentials':
            current = data.get('current')
            if not isinstance(current, str) or not current:
                raise Invalid('请输入当前管理员密码')
            operator = c.execute('SELECT salt,password_hash FROM admin_account WHERE slot=1').fetchone()
            if not secrets.compare_digest(password_digest(current, operator['salt']), operator['password_hash']):
                raise Invalid('当前管理员密码不正确', 403)
            self.set_admin(c, data)
        elif action == 'copy':
            self.save_copy(c, data)
        elif action == 'media':
            return self.save_media(c, data)
        elif action == 'credit':
            values = (number(data, 'stars'), number(data, 'gold'))
            if not c.execute('UPDATE players SET stars=stars+?,gold=gold+? WHERE id=(SELECT player FROM main_account WHERE slot=1)', values).rowcount:
                raise Invalid('请先设置主角账号', 404)
        elif action == 'games':
            self.save_game_rules(c, data)
        elif action == 'maze-end':
            return self.end_maze(c, data)
        elif action == 'game-end':
            return self.end_market_game(c, data)
        elif action == 'reset-skies-best':
            return self.reset_skies_best(c, data)
        elif action == 'pity':
            mid, grade, limit = text(data, 'market', 25), text(data, 'grade', 1), number(data, 'limit', 1, 9999)
            self.market(mid)
            if grade not in ('A', 'S'):
                raise Invalid('保底可选 A 或 S')
            old = c.execute('SELECT grade FROM market_settings WHERE id=?', (mid,)).fetchone()['grade']
            price = number(data, 'price', 0, 100000)
            c.execute('UPDATE market_settings SET grade=?,pity_limit=?,price=? WHERE id=?', (grade, limit, price, mid))
            if old != grade:
                c.execute('UPDATE progress SET pity=0 WHERE market=?', (mid,))
        elif action == 'odds':
            mid = text(data, 'market', 25)
            self.market(mid)
            rates = tuple(number(data, grade, 0, 10000) for grade in GRADES)
            if sum(rates) != 10000:
                raise Invalid('四个等级的概率合计必须为 100%')
            c.execute('UPDATE grade_odds SET c=?,b=?,a=?,s=? WHERE market=?', (*rates, mid))
        elif action == 'gift':
            mid = text(data,'market',25)
            self.market(mid)
            fields = {key: self.gift_field_value(data,key) for key in BATCH_GIFT_FIELDS
                      if key!='exchange_enabled' and (key not in RECYCLE_FIELDS or key in data)}
            fields.update(name=text(data,'name',80), icon=text(data,'icon',24),
                          description=text(data,'description',500,False), image=text(data,'image',64,False))
            fields['exchange_enabled'] = (self.gift_field_value(data,'exchange_enabled') if 'exchange_enabled' in data
                                          else int(fields['active'] and bool(fields['stars'] or fields['gold'])))
            gid = text(data,'id',80,False)
            if gid:
                current = c.execute('SELECT * FROM gifts WHERE id=? AND market=? AND archived=0',(gid,mid)).fetchone()
                if not current:
                    raise Invalid('礼物不存在',404)
                original = data.get('original')
                if original is not None:
                    if not isinstance(original, dict) or original.keys() != fields.keys():
                        raise Invalid('请重新打开奖品编辑后保存')
                    changes = {key: value for key, value in fields.items() if value != original[key]}
                    if any(current[key] not in (original[key],value) for key,value in changes.items()):
                        raise Invalid('奖品资料已更新，请在最新资料上重新编辑。',409)
                else:
                    # Keep the original stock behavior for older browser sessions.
                    old_stock = number(data,'old_stock')
                    if fields['stock'] == old_stock:
                        fields['stock'] = current['stock']
                    elif old_stock != current['stock']:
                        raise Invalid('库存已变更，请重新打开礼物编辑后再调整',409)
                    changes = fields
                fields = {**current, **changes}
            else:
                fields = {'recycle_stars': RECYCLE_STARS, 'recycle_gold': RECYCLE_GOLD, **fields}
            if fields['image'] and not c.execute('SELECT 1 FROM gift_media WHERE hash=?',(fields['image'],)).fetchone():
                raise Invalid('礼物图片不存在')
            if not gid or changes.keys() & set(PRICE_FIELDS):
                self.check_gift_prices(fields)
            if gid:
                if changes:
                    self.update_gifts(c,mid,[gid],changes)
            else:
                gid = secrets.token_hex(12)
                c.execute('''INSERT INTO gifts(id,market,name,icon,grade,weight,stock,stars,gold,active,description,image,exchange_enabled,recycle_stars,recycle_gold)
                             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                          (gid,mid,*(fields[key] for key in ('name','icon','grade','weight','stock','stars','gold','active',
                                                            'description','image','exchange_enabled',*RECYCLE_FIELDS))))
            return {'id': gid}
        elif action == 'batch-gifts':
            self.batch_gifts(c, data)
        elif action == 'prize-review':
            self.review_prize_request(c, data)
        elif action == 'reset':
            self.reset_player(c, data)
        elif action == 'shipped':
            self.mark_shipped(c, text(data, 'item', 40), text(data, 'carrier', 60), text(data, 'tracking', 100))
        elif action == 'batch-shipped':
            self.batch_ship(c, data)
        else:
            raise Invalid('接口不存在', 404)
        return {}



class WorkspaceDirectory(Store):
    def __init__(self, legacy, web):
        legacy = legacy.resolve()
        super().__init__(legacy.with_name(f'{legacy.stem}-management.sqlite3'))
        self.legacy = legacy
        self.web = web
        self.workspaces = legacy.with_name(f'{legacy.stem}-workspaces')
        self.workspaces.mkdir(parents=True, exist_ok=True)
        self.cache_lock = Lock()
        self.apps = {}
        with closing(self.connect()) as c:
            c.execute('PRAGMA journal_mode=WAL')
            c.executescript('''
                CREATE TABLE IF NOT EXISTS super_account (
                    slot INTEGER PRIMARY KEY CHECK(slot=1), username TEXT NOT NULL,
                    salt TEXT NOT NULL, password_hash TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS super_sessions (secret TEXT PRIMARY KEY, expires INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS workspaces (
                    id TEXT PRIMARY KEY, label TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
                    legacy INTEGER NOT NULL DEFAULT 0 CHECK(legacy IN (0,1)),
                    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
                CREATE UNIQUE INDEX IF NOT EXISTS one_legacy ON workspaces(legacy) WHERE legacy=1;
                CREATE TABLE IF NOT EXISTS workspace_aliases (
                    alias TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id),
                    rank INTEGER NOT NULL CHECK(rank BETWEEN 0 AND 3), UNIQUE(workspace,rank));
                CREATE TABLE IF NOT EXISTS workspace_limit (
                    slot INTEGER PRIMARY KEY CHECK(slot=1), cap INTEGER NOT NULL CHECK(cap>=0));
                INSERT OR IGNORE INTO workspace_limit VALUES (1,0);
            ''')
        self.app_for({'id':'legacy','legacy':1})
        with self.transaction() as c:
            if not c.execute('SELECT 1 FROM workspaces WHERE legacy=1').fetchone():
                uid = secrets.token_hex(12)
                c.execute("INSERT INTO workspaces(id,label,enabled,legacy) VALUES (?, '原有集市', 1, 1)", (uid,))
                c.execute('INSERT INTO workspace_aliases VALUES (?,?,0)', (uid, uid))

    def workspace_db(self, workspace):
        return self.legacy if workspace['legacy'] else self.workspaces / (workspace['id'] + '.sqlite3')

    def app_for(self, workspace):
        key = 'legacy' if workspace['legacy'] else workspace['id']
        with self.cache_lock:
            if key not in self.apps:
                db = self.workspace_db(workspace)
                if key != 'legacy' and not db.is_file():
                    raise Invalid('此集市的存档暂不可用', 503)
                self.apps[key] = Bazaar(db, self.web)
            return self.apps[key]

    def resolve(self, aliases):
        with closing(self.connect()) as c:
            if aliases is None:
                row = c.execute('SELECT * FROM workspaces WHERE legacy=1').fetchone()
            elif len(aliases)==1 and LINK_PATTERN.fullmatch(aliases[0].strip().lower()):
                row = c.execute('''SELECT workspaces.* FROM workspace_aliases
                    JOIN workspaces ON workspaces.id=workspace_aliases.workspace WHERE alias=?''',
                                (aliases[0].strip().lower(),)).fetchone()
            else:
                row = None
        if not row:
            raise Invalid('这个集市链接不存在，请确认链接中的 js 值。', 404, 'errWorkspace')
        if not row['enabled']:
            raise Invalid('这个集市已暂停开放。', 403, 'errWorkspace')
        return row

    @staticmethod
    def public_label(workspace):
        return {'id': workspace['id'], 'label': workspace['label']}

    @staticmethod
    def aliases(c, uid):
        return [row['alias'] for row in c.execute('SELECT alias FROM workspace_aliases WHERE workspace=? ORDER BY rank', (uid,))]

    @staticmethod
    def put_links(c, uid, values):
        if not isinstance(values, list) or not 1 <= len(values) <= 4:
            raise Invalid('每个集市需要 1 至 4 个 js 值')
        aliases = [value.strip().lower() if isinstance(value,str) else '' for value in values]
        if not all(LINK_PATTERN.fullmatch(value) for value in aliases):
            raise Invalid('js 值可用 1 至 64 个英文字母、数字、短横线或下划线')
        if len(set(aliases)) != len(aliases):
            raise Invalid('每个 js 值只能填写一次')
        for alias in aliases:
            if c.execute('SELECT 1 FROM workspace_aliases WHERE alias=? AND workspace<>?', (alias,uid)).fetchone():
                raise Invalid(f'链接标识「{alias}」已被其他集市使用', 409)
        c.execute('DELETE FROM workspace_aliases WHERE workspace=?', (uid,))
        c.executemany('INSERT INTO workspace_aliases VALUES (?,?,?)',
                      ((alias,uid,index) for index,alias in enumerate(aliases)))
        return aliases

    def update_links(self, workspace, data, source_alias):
        with self.transaction() as c:
            current = self.require_workspace(c, workspace['id'])
            if not current['enabled']:
                raise Invalid('这个集市已暂停开放。', 403, 'errWorkspace')
            if source_alias and source_alias not in self.aliases(c, workspace['id']):
                raise Invalid('这个集市链接已变更，请打开最新链接。', 409, 'errWorkspace')
            return self.put_links(c, workspace['id'], data.get('links'))

    @staticmethod
    def require_workspace(c, uid):
        row = c.execute('SELECT * FROM workspaces WHERE id=?', (uid,)).fetchone()
        if not row:
            raise Invalid('该集市不存在', 404)
        return row

    def set_super(self, c, data):
        username, salt, hashed = self.credentials(data)
        c.execute('''INSERT INTO super_account VALUES (1,?,?,?) ON CONFLICT(slot) DO UPDATE
                     SET username=excluded.username,salt=excluded.salt,password_hash=excluded.password_hash''',
                  (username,salt,hashed))
        c.execute('DELETE FROM super_sessions')

    @staticmethod
    def super_session(c, token):
        if not token or not c.execute('SELECT 1 FROM super_sessions WHERE secret=? AND expires>?',
                                     (digest(token),int(time.time()))).fetchone():
            raise Invalid('请先登录超级管理员后台', 401)

    @staticmethod
    def check_capacity(c):
        cap = c.execute('SELECT cap FROM workspace_limit WHERE slot=1').fetchone()['cap']
        active = c.execute('SELECT count(*) FROM workspaces WHERE enabled=1').fetchone()[0]
        if cap and active>=cap:
            raise Invalid('已达到启用主角数量上限', 409)

    @staticmethod
    def role_data(data, role):
        return {'username':data.get(role+'_username'),'password':data.get(role+'_password')}

    def create_workspace(self, c, data):
        self.check_capacity(c)
        label = text(data, 'label', 80)
        uid = secrets.token_hex(12)
        c.execute('INSERT INTO workspaces(id,label,enabled) VALUES (?,?,1)', (uid,label))
        self.put_links(c, uid, data.get('links') or [uid])
        db = self.workspace_db({'id':uid,'legacy':0})
        try:
            app = Bazaar(db,self.web)
            with app.transaction() as tenant:
                app.set_admin(tenant,self.role_data(data,'admin'))
                app.set_account(tenant,self.role_data(data,'hero'))
        except Exception:
            for suffix in ('','-wal','-shm'):
                db.with_name(db.name+suffix).unlink(missing_ok=True)
            raise
        return {'id':uid}

    def dashboard(self, c):
        rows = []
        for workspace in c.execute('SELECT * FROM workspaces ORDER BY legacy DESC, created, label'):
            db = self.workspace_db(workspace)
            if db.is_file():
                with closing(sqlite3.connect(db.as_uri()+'?mode=ro',uri=True)) as tenant:
                    admin = tenant.execute('SELECT username FROM admin_account WHERE slot=1').fetchone()
                    hero = tenant.execute('SELECT username FROM main_account WHERE slot=1').fetchone()
            else:
                admin=hero=None
            rows.append({**dict(workspace), 'links': self.aliases(c,workspace['id']),
                         'admin':admin[0] if admin else None,'hero':hero[0] if hero else None})
        operator = c.execute('SELECT username FROM super_account WHERE slot=1').fetchone()['username']
        cap = c.execute('SELECT cap FROM workspace_limit WHERE slot=1').fetchone()['cap']
        return {'workspaces':rows,'cap':cap,'operator':operator}

    def supervise(self, c, task, data):
        if task == 'create':
            return self.create_workspace(c,data)
        if task == 'limit':
            cap = number(data,'cap',0,1000000)
            active = c.execute('SELECT count(*) FROM workspaces WHERE enabled=1').fetchone()[0]
            if cap and cap < active:
                raise Invalid(f'当前有 {active} 组已启用，请先暂停多出的集市',409)
            c.execute('UPDATE workspace_limit SET cap=? WHERE slot=1',(cap,))
            return {}
        if task == 'credentials':
            account = c.execute('SELECT salt,password_hash FROM super_account WHERE slot=1').fetchone()
            current = data.get('current')
            if not isinstance(current,str) or not 1<=len(current)<=128 or not secrets.compare_digest(password_digest(current,account['salt']),account['password_hash']):
                raise Invalid('当前密码不正确',403)
            self.set_super(c,data)
            return {}
        workspace = self.require_workspace(c,text(data,'id',24))
        uid = workspace['id']
        if task == 'workspace':
            label = text(data,'label',80)
            enabled = number(data,'enabled',0,1)
            if enabled and not workspace['enabled']:
                self.check_capacity(c)
            links = self.put_links(c,uid,data.get('links'))
            c.execute('UPDATE workspaces SET label=?,enabled=? WHERE id=?',(label,enabled,uid))
            return {'links':links}
        if task in ('reset-admin','reset-hero'):
            app = self.app_for(workspace)
            with app.transaction() as tenant:
                if task == 'reset-admin':
                    app.set_admin(tenant,data)
                else:
                    app.set_account(tenant,data)
            return {}
        raise Invalid('接口不存在',404)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, request, address, server):
        super().__init__(request, address, server, directory=server.web)

    def log_message(self, fmt, *args):
        # Authentication and shipping fields live in headers or JSON, never in the access log.
        if urlsplit(self.path).path.startswith('/api/'):
            return
        super().log_message(fmt, *args)

    def json_response(self, value, status=200, cookie=None):
        payload = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        if cookie is not None:
            self.send_header('Set-Cookie', cookie)
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def session_token(self, name):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get('Cookie', ''))
        except CookieError:
            return ''
        token = cookie.get(name)
        return token.value if token and re.fullmatch(r'[A-Za-z0-9_-]{43}', token.value) else ''

    def session_cookie(self, token='', *, supervisor=False, player=False):
        age = SESSION_AGE if token else 0
        secure = '' if self.server.serve_web else '; Secure'
        if supervisor:
            name, path = SUPER_COOKIE, '/api/super'
        elif player:
            name, path = self.player_name, '/api'
        else:
            name, path = self.admin_name, '/api/admin'
        return f'{name}={token}; Path={path}; Max-Age={age}; HttpOnly; SameSite=Strict{secure}'

    def image(self, app, key):
        if not re.fullmatch(r'[0-9a-f]{64}', key):
            self.json_response({'error': '图片不存在'}, 404)
            return
        with closing(app.connect()) as c:
            row = c.execute('SELECT mime,data FROM gift_media WHERE hash=?', (key,)).fetchone()
        if not row:
            self.json_response({'error': '图片不存在'}, 404)
            return
        self.send_response(200)
        self.send_header('Content-Type', row['mime'])
        self.send_header('Content-Length', str(len(row['data'])))
        self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(row['data'])

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path.startswith('/api/'):
            self.api(url, False)
        elif self.server.serve_web:
            if url.path in ('/admin','/super'):
                self.path = url.path + '.html'
            super().do_GET()
        else:
            self.send_error(404)

    def do_POST(self):
        self.api(urlsplit(self.path), True)

    def body(self, size_limit):
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= size_limit:
                raise ValueError()
            value = json.loads(self.rfile.read(size))
            if not isinstance(value, dict):
                raise ValueError()
            return value
        except (ValueError, UnicodeDecodeError):
            raise Invalid('请求内容无效') from None

    def super_api(self, directory, path, post):
        token = self.session_token(SUPER_COOKIE)
        if not post:
            if path != '/api/super':
                raise Invalid('接口不存在',404)
            with closing(directory.connect()) as c:
                directory.super_session(c,token)
                self.json_response(directory.dashboard(c))
            return
        self.ensure_json_post()
        task = path.rsplit('/',1)[1]
        with directory.transaction() as c:
            cookie = None
            if task == 'login':
                data = self.body(16384)
                session, _ = directory.authenticate(c,data,'super','super_account','super_sessions')
                cookie = self.session_cookie(session,supervisor=True)
                result = {}
            else:
                directory.super_session(c,token)
                data = self.body(1024*1024 if task in ('create','reset-admin','reset-hero') else 16384)
                if task == 'logout':
                    c.execute('DELETE FROM super_sessions WHERE secret=?',(digest(token),))
                    result = {}
                else:
                    result = directory.supervise(c,task,data)
                if task in ('logout','credentials'):
                    cookie = self.session_cookie(supervisor=True)
        self.json_response(result,cookie=cookie)

    def ensure_json_post(self):
        if self.headers.get('Sec-Fetch-Site') == 'cross-site' or self.headers.get_content_type() != 'application/json':
            raise Invalid('请求来源无效',403)

    def market_game_api(self, app, workspace, match, post, data, token, admin):
        namespace, kind, action = match.groups()
        preview = namespace == 'admin/game-preview'
        if (action in ('finish', 'checkpoint') and not post) or (action == 'status' and (post or not preview)):
            raise Invalid('接口不存在', 404)
        if action == 'checkpoint' and kind != 'skies':
            raise Invalid('接口不存在', 404)
        with (app.transaction() if post else closing(app.connect())) as c:
            if preview:
                app.admin_session(c, admin)
                if action == 'status':
                    return {'enabled': True, 'type': kind, 'reward': 0,
                            'workspace': self.server.directory.public_label(workspace),
                            'difficulty': app.game_difficulty(c, kind), 'difficulty_fields': GAME_DIFFICULTY[kind]}
                owner = digest(admin)
                settings = None
            else:
                if not post:
                    c.execute('BEGIN')
                owner = app.player(c, token)
                settings = app.game_settings(c, kind)
                if not settings['enabled']:
                    raise Invalid('本组当前未开放这款小游戏。', 409, 'errGameUnavailable')
            if action == 'checkpoint':
                return app.checkpoint_skies(c, owner, data, preview)
            if action == 'finish':
                return app.finish_market_game(c, owner, kind, data, preview=preview)
            if post:
                challenge = app.start_market_game(c, owner, kind, data, settings, preview=preview)
            else:
                challenge = app.current_market_game(c, owner, kind, preview)
            result = {'challenge': challenge}
            if not preview:
                result['usage'] = app.game_usage(c, owner, app.game_settings(c, kind) if post else settings)
            return result

    def api(self, url, post):
        directory = self.server.directory
        path = url.path
        bearer = self.headers.get('Authorization', '').removeprefix('Bearer ')
        if len(bearer) > 200:
            bearer = ''
        try:
            if path == '/api/super' or path.startswith('/api/super/'):
                self.super_api(directory,path,post)
                return
            aliases = parse_qs(url.query,keep_blank_values=True).get('js')
            workspace = directory.resolve(aliases)
            expected = self.headers.get('X-Bazaar-Workspace')
            if expected and expected != workspace['id']:
                raise Invalid('这个集市链接已变更，请打开最新链接。',409,'errWorkspace')
            app = directory.app_for(workspace)
            if not post and path.startswith('/api/media/'):
                self.image(app,path.removeprefix('/api/media/'))
                return
            suffix = '' if workspace['legacy'] else '_'+workspace['id']
            self.admin_name = ADMIN_COOKIE+suffix
            self.player_name = PLAYER_COOKIE+suffix
            admin = self.session_token(self.admin_name)
            player_cookie = self.session_token(self.player_name)
            token = bearer or player_cookie
            cookie = None
            admin_path = path == '/api/admin' or path.startswith('/api/admin/')
            if post and (admin_path or path in ('/api/login','/api/logout') or (player_cookie and not bearer)):
                self.ensure_json_post()
            size_limit = 390000 if path in ('/api/admin/media','/api/admin/copy') and admin else 16384
            if (path == '/api/admin/batch-gifts' and admin) or (path == '/api/batch-items' and token):
                size_limit = BATCH_BODY_LIMIT
            if path in ('/api/login','/api/admin/login') or (path in ('/api/admin/account','/api/admin/credentials') and admin):
                size_limit = 1024 * 1024
            if path in ('/api/games/skies/checkpoint', '/api/admin/game-preview/skies/checkpoint'):
                size_limit = 48000
            data = self.body(size_limit) if post else {}
            game = re.fullmatch(r'/api/(games|admin/game-preview)/([a-z]+)(?:/(status|finish|checkpoint))?', path)
            if game and game[2] in ARCADE_GAMES:
                self.json_response(self.market_game_api(app, workspace, game, post, data, token, admin))
                return
            if post and path in ('/api/admin/item-history','/api/admin/player-activity'):
                with closing(app.connect()) as c:
                    c.execute('BEGIN')
                    app.admin_session(c, admin)
                    result = app.admin_player_activity(c, data) if path.endswith('/player-activity') else app.admin_item_history(c, data)
                    self.json_response(result)
                return
            if post and path == '/api/admin/links':
                with closing(app.connect()) as c:
                    app.admin_session(c,admin)
                links = directory.update_links(workspace,data,aliases[0].strip().lower() if aliases else None)
                self.json_response({'links':links})
                return
            if not post:
                with closing(app.connect()) as c:
                    if path == '/api/site':
                        result = {**app.public(c),'workspace':directory.public_label(workspace)}
                    elif path == '/api/workspace':
                        result = {'workspace':directory.public_label(workspace)}
                    elif path == '/api/board':
                        result = app.board(c)
                    elif path == '/api/games':
                        c.execute('BEGIN')
                        result = {**app.game_settings(c), 'workspace': directory.public_label(workspace)}
                        player = None
                        if token and result['enabled']:
                            try:
                                player = app.player(c, token)
                            except Invalid:
                                pass
                        library = app.game_catalog(c, result['day'], player) if result['enabled'] else []
                        result['library'] = library
                        if player and library:
                            first = library[0]
                            result['maze_round' if first['game'] == 'maze' else 'game_round'] = first['round']
                    elif path == '/api/games/maze':
                        c.execute('BEGIN')
                        player = app.player(c, token)
                        settings = app.maze_config(c)
                        result = {'challenge': app.current_maze(c, player), 'usage': app.maze_usage(c, player, settings)}
                    elif path == '/api/admin/maze-preview/status':
                        app.admin_session(c, admin)
                        result = {'enabled': True, 'type': 'maze', 'reward': 0, 'workspace': directory.public_label(workspace),
                                  'difficulty': app.game_difficulty(c, 'maze'), 'difficulty_fields': GAME_DIFFICULTY['maze']}
                    elif path == '/api/admin/maze-preview':
                        app.admin_session(c, admin)
                        result = {'challenge': app.current_maze_preview(c, digest(admin))}
                    elif path == '/api/player-session':
                        try:
                            player = app.player(c, player_cookie)
                        except Invalid:
                            result = {'state': None}
                        else:
                            result = {'state': app.state(c, player)}
                    elif path == '/api/state':
                        result = app.state(c, app.player(c, token))
                    elif path == '/api/prize-requests':
                        result = {'requests': app.prize_requests(c, app.player(c, token))}
                    elif path == '/api/admin':
                        app.admin_session(c,admin)
                        with closing(directory.connect()) as r:
                            links = directory.aliases(r,workspace['id'])
                        result = {**app.admin(c,'list',{}),'workspace':directory.public_label(workspace),'links':links}
                    else:
                        raise Invalid('没有权限或接口不存在', 401)
            else:
                with app.transaction() as c:
                    if path == '/api/login':
                        result = {**app.login(c,data),'workspace':directory.public_label(workspace)}
                        cookie = self.session_cookie(result['token'], player=True)
                    elif path == '/api/logout':
                        try:
                            signing_out = app.player(c, token)
                        except Invalid:
                            pass
                        else:
                            app.record_activity(c, signing_out, 'logout')
                        for session in {bearer, player_cookie} - {''}:
                            c.execute('DELETE FROM main_sessions WHERE secret=?', (digest(session),))
                        cookie = self.session_cookie(player=True)
                        result = {}
                    elif path == '/api/admin/login':
                        session, _ = app.authenticate(c, data, 'admin', 'admin_account', 'admin_sessions')
                        cookie = self.session_cookie(session)
                        result = {'workspace':directory.public_label(workspace)}
                    elif path.startswith('/api/admin/'):
                        session = admin
                        app.admin_session(c, session)
                        task = path.rsplit('/', 1)[1]
                        if task == 'logout':
                            c.execute('DELETE FROM admin_sessions WHERE secret=?', (digest(session),))
                            result = {}
                        elif path == '/api/admin/maze-preview':
                            result = {'challenge': app.start_maze_preview(c, digest(session), data)}
                        elif path == '/api/admin/maze-preview/finish':
                            result = app.finish_maze_preview(c, digest(session), data)
                        else:
                            result = app.admin(c, task, data)
                        if task in ('logout', 'credentials'):
                            cookie = self.session_cookie()
                    elif path == '/api/board/step':
                        result = app.board_step(c, app.player(c, token), data)
                    elif path == '/api/games/maze':
                        player = app.player(c, token)
                        result = {'challenge': app.start_maze(c, player, data), 'usage': app.maze_usage(c, player)}
                    elif path == '/api/games/maze/finish':
                        result = app.finish_maze(c, app.player(c, token), data)
                    else:
                        player = app.player(c, token)
                        revision = data.get('revision')
                        if revision is not None and revision != c.execute('SELECT revision FROM board_epoch WHERE slot=1').fetchone()[0]:
                            raise Invalid('主角记录已清空，请刷新后继续', 409, 'errBoardChanged')
                        request_id = text(data, 'request', 80)
                        prior = c.execute('SELECT result,operation FROM requests WHERE player=? AND id=?', (player, request_id)).fetchone()
                        if prior:
                            if prior['operation'] != path:
                                raise Invalid('请求编号重复', 409)
                            result = json.loads(prior['result'])
                        else:
                            if path == '/api/draw':
                                result = app.draw(c, player, data)
                            elif path == '/api/batch-items':
                                result = app.batch_items(c, player, data)
                            elif path == '/api/prize-requests':
                                result = app.submit_prize_request(c, player, data)
                            elif path in ('/api/exchange','/api/recycle','/api/ship','/api/cancel'):
                                result = app.change_item(c, player, path.rsplit('/', 1)[1], data)
                            else:
                                raise Invalid('接口不存在', 404)
                            c.execute('INSERT INTO requests VALUES (?,?,?,?)', (player, request_id, path, json.dumps(result)))
                        if path != '/api/prize-requests':
                            result = {**result, 'state': app.state(c, player)}
            self.json_response(result, cookie=cookie)
        except Invalid as exc:
            self.json_response({'error': str(exc), 'code': exc.code, 'values': exc.values}, exc.status)
        except (ValueError, sqlite3.Error) as exc:
            print(f'Gift API error: {type(exc).__name__}', flush=True)
            self.json_response({'error': '集市服务暂不可用，请稍后重试。', 'code': 'errServer'}, 503)
        except (BrokenPipeError, ConnectionResetError):
            pass


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--db', type=Path, default=ROOT / '.gifts' / 'bazaar.sqlite3')
    args.add_argument('--web-root', type=Path, default=WEB)
    args.add_argument('--port', type=int, default=8092)
    args.add_argument('--serve-web', action='store_true')
    args.add_argument('--open', action='store_true')
    args.add_argument('--set-admin-file', type=Path)
    args.add_argument('--set-main-file', type=Path)
    args.add_argument('--set-super-file', type=Path)
    config = args.parse_args()
    os.umask(0o077)
    if config.set_admin_file or config.set_main_file:
        app = Bazaar(config.db,config.web_root)
        with app.transaction() as c:
            account_file = config.set_admin_file or config.set_main_file
            apply = app.set_admin if config.set_admin_file else app.set_account
            apply(c,json.loads(account_file.read_text(encoding='utf-8')))
        return
    directory = WorkspaceDirectory(config.db,config.web_root)
    if config.set_super_file:
        with directory.transaction() as c:
            directory.set_super(c,json.loads(config.set_super_file.read_text(encoding='utf-8')))
        return
    with ThreadingHTTPServer(('127.0.0.1', config.port), Handler) as server:
        server.directory, server.serve_web, server.web = directory, config.serve_web, str(config.web_root)
        url = f'http://127.0.0.1:{server.server_port}/'
        print(f'Local: {url}', flush=True)
        if config.open:
            webbrowser.open(url)
        server.serve_forever()


if __name__ == '__main__':
    main()
