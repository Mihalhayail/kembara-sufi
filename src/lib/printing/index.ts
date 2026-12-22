export type Paper = "58mm" | "80mm";

/**
 * Titik integrasi printer. Saat ini hanya ada driver browser (window.print()).
 *
 * Untuk cetak ESC/POS langsung, buat driver baru yang mengimplementasikan
 * ReceiptPrinter (mis. memakai QZ Tray yang terpasang di komputer kasir),
 * lalu kembalikan driver itu dari getPrinter(). Halaman struk tidak perlu diubah.
 * Browser TIDAK bisa begitu saja mengakses printer USB; lihat README.
 */
export interface ReceiptPrinter {
  method: string;
  print(element: HTMLElement, paper: Paper): Promise<void>;
}

const browserPrinter: ReceiptPrinter = {
  method: "browser",
  async print(element, paper) {
    const mm = Math.max(1, Math.ceil((element.getBoundingClientRect().height * 25.4) / 96));
    const style = document.createElement("style");
    style.textContent = `@page { size: ${paper} ${mm}mm; margin: 0; }
      @media print {
        html, body {
          width: ${paper};
          height: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
      }`;
    document.head.appendChild(style);
    try { window.print(); } finally { style.remove(); }
  },
};

export const getPrinter = (): ReceiptPrinter => browserPrinter;
