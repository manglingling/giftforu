export function skies(host, layout, saved, save, finish, signal, preview, getBest, checkpoint) {
  const frame = document.createElement('iframe');
  frame.className = 'keyboard-course';
  frame.title = 'Keyboard Skies · 云端键盘';
  frame.allow = 'autoplay';
  frame.giftRun = {
    layout, saved, save, preview, checkpoint,
    get best() { return getBest() },
    finish(solution) {
      if (signal.aborted) return;
      frame.remove();
      finish(solution);
    }
  };
  frame.src = './keyboard/index.html';
  signal.addEventListener('abort', () => frame.remove(), {once:true});
  host.appendChild(frame);
  frame.focus();
}
