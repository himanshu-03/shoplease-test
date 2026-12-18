let lockCount = 0;
let savedScrollY = 0;
let prevHtmlOverflow = '';
let prevHtmlOverscroll = '';
let prevBodyOverflow = '';
let prevBodyPosition = '';
let prevBodyTop = '';
let prevBodyLeft = '';
let prevBodyRight = '';
let prevBodyWidth = '';
let prevBodyOverscroll = '';

export function acquireScrollLock(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  if (lockCount === 0) {
    const htmlStyle = document.documentElement.style;
    const bodyStyle = document.body.style;

    savedScrollY = window.scrollY || window.pageYOffset || 0;
    prevHtmlOverflow = htmlStyle.overflow;
    prevHtmlOverscroll = htmlStyle.overscrollBehavior;
    prevBodyOverflow = bodyStyle.overflow;
    prevBodyPosition = bodyStyle.position;
    prevBodyTop = bodyStyle.top;
    prevBodyLeft = bodyStyle.left;
    prevBodyRight = bodyStyle.right;
    prevBodyWidth = bodyStyle.width;
    prevBodyOverscroll = bodyStyle.overscrollBehavior;

    htmlStyle.overflow = 'hidden';
    htmlStyle.overscrollBehavior = 'none';
    bodyStyle.overflow = 'hidden';
    bodyStyle.overscrollBehavior = 'none';
    bodyStyle.position = 'fixed';
    bodyStyle.top = `-${savedScrollY}px`;
    bodyStyle.left = '0';
    bodyStyle.right = '0';
    bodyStyle.width = '100%';
  }

  lockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);

    if (lockCount === 0) {
      const htmlStyle = document.documentElement.style;
      const bodyStyle = document.body.style;

      htmlStyle.overflow = prevHtmlOverflow;
      htmlStyle.overscrollBehavior = prevHtmlOverscroll;
      bodyStyle.overflow = prevBodyOverflow;
      bodyStyle.position = prevBodyPosition;
      bodyStyle.top = prevBodyTop;
      bodyStyle.left = prevBodyLeft;
      bodyStyle.right = prevBodyRight;
      bodyStyle.width = prevBodyWidth;
      bodyStyle.overscrollBehavior = prevBodyOverscroll;

      window.scrollTo(0, savedScrollY);
    }
  };
}
