import type { ChatAttachment } from "@/types/chat"

const MAX_DIMENSION = 1280
const JPEG_QUALITY = 0.82

export async function fileToAttachment(file: File): Promise<ChatAttachment> {
  if (!file.type.startsWith("image/")) {
    throw new Error("이미지 파일만 첨부할 수 있습니다.")
  }

  const dataUrl = await readAndCompressImage(file)

  return {
    id: crypto.randomUUID(),
    mimeType: "image/jpeg",
    dataUrl,
    name: file.name || "image.jpg",
  }
}

function readAndCompressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("이미지를 읽지 못했습니다."))
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== "string") {
        reject(new Error("이미지를 읽지 못했습니다."))
        return
      }

      const image = new Image()
      image.onerror = () => reject(new Error("이미지 변환에 실패했습니다."))
      image.onload = () => {
        const { width, height } = fitWithin(image.width, image.height, MAX_DIMENSION)
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("이미지 변환에 실패했습니다."))
          return
        }
        ctx.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY))
      }
      image.src = result
    }
    reader.readAsDataURL(file)
  })
}

function fitWithin(width: number, height: number, max: number) {
  if (width <= max && height <= max) return { width, height }
  const ratio = Math.min(max / width, max / height)
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  }
}

