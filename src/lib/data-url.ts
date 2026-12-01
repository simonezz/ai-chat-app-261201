export function dataUrlToBase64(dataUrl: string) {
  const commaIndex = dataUrl.indexOf(",")
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl
}
