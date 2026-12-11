import { BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";

export async function scanQrCode(): Promise<string> {
  const permissions = await BarcodeScanner.checkPermissions();
  if (permissions.camera !== "granted") {
    const granted = await BarcodeScanner.requestPermissions();
    if (granted.camera !== "granted") throw new Error("Camera permission is required to scan.");
  }
  const result = await BarcodeScanner.scan();
  const raw = result.barcodes[0]?.rawValue ?? result.barcodes[0]?.displayValue;
  if (!raw) throw new Error("No QR code found.");
  return raw;
}
