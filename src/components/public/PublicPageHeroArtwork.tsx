import type { CSSProperties, ReactNode } from "react";

export default function PublicPageHeroArtwork({ image, mobileImage, position = "center center", children, className = "" }: { image?: string; mobileImage?: string; position?: string; children: ReactNode; className?: string }) {
  const safeImage = typeof image === "string" && image.trim() && ((image.startsWith("/") && !image.startsWith("//")) || /^https:\/\//i.test(image)) ? image : "";
  const safeMobile = typeof mobileImage === "string" && mobileImage.trim() && ((mobileImage.startsWith("/") && !mobileImage.startsWith("//")) || /^https:\/\//i.test(mobileImage)) ? mobileImage : "";
  const style = { "--tgo-hero-position": position } as CSSProperties;
  return <section className={"tgo-public-art-hero " + className} style={style}>
    {safeImage && <picture className="tgo-public-art-hero__media"><source media="(max-width: 640px)" srcSet={safeMobile || safeImage}/><img src={safeImage} alt="" aria-hidden="true" fetchPriority="high" decoding="async"/></picture>}
    <div className="tgo-public-art-hero__shade" aria-hidden="true"/><div className="tgo-public-art-hero__content">{children}</div>
  </section>;
}
