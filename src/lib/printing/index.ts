export type Paper = "48mm" | "80mm";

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
    // Tinggi halaman mengikuti panjang struk, lebar mengikuti kertas.
    const mm = Math.ceil((element.getBoundingClientRect().height * 25.4) / 96) + 8;
    const style = document.createElement("style");
    style.textContent = `@page { size: ${paper} ${Math.max(mm, 90)}mm; margin: 0; }`;
    document.head.appendChild(style);
    try { window.print(); } finally { style.remove(); }
  },
};

export const getPrinter = (): ReceiptPrinter => browserPrinter;
