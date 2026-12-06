"use client"

import React, { useEffect, useState } from "react"
import Image, { type ImageProps } from "next/image"
import { getCdnFallbackUrl } from "@/lib/utils"

/**
 * Next.js Image wrapper that falls back from jsDelivr to raw.githubusercontent.com on load error.
 */
export function FallbackImage({ src, onError, ...props }: ImageProps) {
  const initialSrc = typeof src === "string" ? src : ""
  const [imgSrc, setImgSrc] = useState<ImageProps["src"]>(src)

  useEffect(() => {
    setImgSrc(src)
  }, [src])

  return (
    <Image
      {...props}
      src={imgSrc || initialSrc}
      onError={(e) => {
        const current = typeof imgSrc === "string" ? imgSrc : ""
        const fallback = getCdnFallbackUrl(current)
        if (fallback && fallback !== current) {
          setImgSrc(fallback)
          return
        }
        onError?.(e)
      }}
    />
  )
}

/**
 * Native <img> wrapper that falls back from jsDelivr to raw.githubusercontent.com on load error.
 */
export function FallbackImg({
  src,
  onError,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [imgSrc, setImgSrc] = useState<string | undefined>(
    typeof src === "string" ? src : undefined
  )

  useEffect(() => {
    setImgSrc(typeof src === "string" ? src : undefined)
  }, [src])

  return (
    <img
      {...props}
      src={imgSrc}
      onError={(e) => {
        const fallback = getCdnFallbackUrl(imgSrc)
        if (fallback && fallback !== imgSrc) {
          setImgSrc(fallback)
          return
        }
        onError?.(e)
      }}
    />
  )
}
