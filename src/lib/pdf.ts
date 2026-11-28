/** Renders a page element to an A4 PDF and downloads it. The browser lays out the Hindi text, so conjuncts stay correct. */
export async function downloadPdf(el: HTMLElement, filename: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: "#fbfaf7",
    ignoreElements: (node) => node.classList?.contains("no-print") ?? false,
  });
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 24;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const scale = width / canvas.width;
  const sliceHeight = Math.floor((pdf.internal.pageSize.getHeight() - margin * 2) / scale);
  for (let y = 0; y < canvas.height; y += sliceHeight) {
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = Math.min(sliceHeight, canvas.height - y);
    slice.getContext("2d")!.drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
    if (y > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, width, slice.height * scale);
  }
  pdf.save(filename);
}
