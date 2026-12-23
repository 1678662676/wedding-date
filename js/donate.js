/* 打赏弹窗：顶部和结果页两个入口，点遮罩、× 或按 Esc 关闭 */
(() => {
  const mask = document.getElementById('donateMask');
  const show = on => mask.classList.toggle('hidden', !on);
  ['openDonateTop', 'openDonateResult'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', () => show(true));
  });
  document.getElementById('closeDonate').addEventListener('click', () => show(false));
  mask.addEventListener('click', e => { if (e.target === mask) show(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
})();
