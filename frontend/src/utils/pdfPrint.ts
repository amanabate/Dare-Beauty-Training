/**
 * Print a generated PDF: opens the browser's print dialog from a hidden frame, so the exact PDF
 * (not a re-rendered web page) is what prints. If the browser cannot print from a frame, the PDF
 * opens in a new tab (where its own Print button works), or downloads when pop-ups are blocked.
 */
type Doc = import('jspdf').jsPDF;

export function printPdf(doc: Doc, title: string, fileName: string): Promise<void> {
  doc.setProperties({ title });
  const url = URL.createObjectURL(doc.output('blob'));
  return new Promise<void>(resolve => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    const cleanup = () => setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
    const fallback = () => {
      if (!window.open(url, '_blank')) doc.save(fileName);
    };
    frame.onload = () => {
      setTimeout(() => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          fallback();
        }
        cleanup();
        resolve();
      }, 300);
    };
    frame.src = url;
    document.body.appendChild(frame);
  });
}
