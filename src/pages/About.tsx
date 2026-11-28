import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ATELIER_BACKDROP, NEW_ARRIVALS } from "../data";
import GalleryImage from "../components/GalleryImage";
import BrandLogo from "../components/BrandLogo";

export default function About() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#F3F2EE] -mt-[70px] sm:-mt-[78px] pt-24 sm:pt-32 pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
        {/* Exact ZTTW Dark Split About Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <div className="lg:col-span-6 aspect-[4/5] bg-[#1A1A1D] rounded-[4px] overflow-hidden">
            <GalleryImage
              src={NEW_ARRIVALS[1]?.image || ATELIER_BACKDROP.image}
              alt="BTNX Osun Atelier"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 space-y-6 max-w-xl">
            <BrandLogo className="h-8 w-auto text-[#F3F2EE]" />

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[68px] font-bold uppercase leading-[0.95] tracking-[-0.035em] text-[#F3F2EE]">
              OSUN TO
              <br />
              THE WORLD
            </h1>

            <p className="text-sm sm:text-base text-white/85 leading-relaxed">
              BTNX is a contemporary streetwear and everyday luxury label inspired by the ethos{" "}
              <strong className="text-white">&ldquo;The World is Yours.&rdquo;</strong> Based in
              Osogbo, Osun State, Nigeria, BTNX redefines modern Nigerian fashion with heavyweight
              fabrics, disciplined silhouettes, and timeless pieces crafted to inspire confidence
              and individuality.
            </p>

            <p className="text-sm text-white/65 leading-relaxed">
              Every release is engineered in small runs—from 480gsm loopback fleece hoodies and
              raglan knitwear to cropped brushed-wool overshirts and vegan-leather outerwear—packed
              in signature cotton garment boxes and delivered nationwide within 2 to 4 business days.
            </p>

            <div className="pt-3 flex flex-wrap items-center gap-4">
              <Link to="/shop" className="cc-btn-light">
                <span>EXPLORE COLLECTION</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
              <Link
                to="/support"
                className="font-mono text-xs uppercase tracking-[0.1em] text-white/80 hover:text-white underline underline-offset-4"
              >
                CONTACT CONCIERGE →
              </Link>
            </div>
          </div>
        </div>

        {/* 3 Atelier Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-12 border-t border-white/12">
          {[
            {
              num: "01",
              title: "HEAVYWEIGHT CRAFT",
              body: "460–480gsm organic loopback cotton, merino-blend knitwear, and custom hardware built for years of wear.",
            },
            {
              num: "02",
              title: "OSUN DISPATCH HUB",
              body: "Inspected, steamed, and dispatched within 24 hours from Osogbo across all 36 Nigerian states and Abuja.",
            },
            {
              num: "03",
              title: "CONCIERGE EXPERIENCE",
              body: "Direct WhatsApp checkout, 14-day complimentary size exchanges, and AI-connected account tracking.",
            },
          ].map((pillar) => (
            <div
              key={pillar.num}
              className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5"
            >
              <span className="font-mono text-xs text-[#FFCF00]">{pillar.num}</span>
              <h2 className="font-display text-xl font-bold uppercase text-[#F3F2EE]">
                {pillar.title}
              </h2>
              <p className="text-xs sm:text-sm text-white/70 leading-relaxed">{pillar.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
