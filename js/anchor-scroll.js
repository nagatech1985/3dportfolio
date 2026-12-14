let anchorScrollFrame = 0;

function cancelAnchorScroll() {
  if (anchorScrollFrame) {
    window.cancelAnimationFrame(anchorScrollFrame);
    anchorScrollFrame = 0;
  }
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || event.defaultPrevented || event.button !== 0) {
    return;
  }

  const link = event.target.closest('a[href^="#"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !link.hash) {
    return;
  }

  const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
  if (!target) {
    return;
  }

  event.preventDefault();
  cancelAnchorScroll();

  const start = window.scrollY;
  const scrollOffset = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const destination = Math.max(
    0,
    target.getBoundingClientRect().top + start - scrollOffset,
  );
  const duration = Math.min(900, Math.max(350, Math.abs(destination - start) * 0.25));
  let startTime;

  if (window.location.hash !== link.hash) {
    window.history.pushState(null, "", link.hash);
  }

  const animateScroll = (time) => {
    startTime ??= time;
    const progress = Math.min((time - startTime) / duration, 1);
    const easedProgress =
      progress < 0.5
        ? 4 * progress ** 3
        : 1 - (-2 * progress + 2) ** 3 / 2;

    window.scrollTo({
      top: start + (destination - start) * easedProgress,
      behavior: "instant",
    });

    if (progress < 1) {
      anchorScrollFrame = window.requestAnimationFrame(animateScroll);
    } else {
      anchorScrollFrame = 0;
    }
  };

  anchorScrollFrame = window.requestAnimationFrame(animateScroll);
});

["keydown", "pointerdown", "touchstart", "wheel"].forEach((eventName) => {
  window.addEventListener(eventName, cancelAnchorScroll, { passive: true });
});
