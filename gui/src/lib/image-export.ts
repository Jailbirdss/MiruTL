export async function fetchImageExport(url: string, originalName: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not download the image.");

  const blob = await response.blob();
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...header);
  let type: string;
  let extension: string;

  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    [type, extension] = ["image/jpeg", ".jpg"];
  } else if (signature.startsWith("\x89PNG\r\n\x1a\n")) {
    [type, extension] = ["image/png", ".png"];
  } else if (signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP") {
    [type, extension] = ["image/webp", ".webp"];
  } else if (signature.startsWith("BM")) {
    [type, extension] = ["image/bmp", ".bmp"];
  } else {
    throw new Error("Unsupported result image format.");
  }

  const base = originalName.replace(/\.[^.]+$/, "") || "comic";
  return {
    blob: blob.type === type ? blob : blob.slice(0, blob.size, type),
    fileName: `${base}_MiruTL${extension}`,
    type,
    extension,
  };
}
