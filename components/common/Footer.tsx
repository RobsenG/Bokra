import React from "react";
import Link from "next/link";

export default function Footer() {
  return (
    <footer className="bg-[#f0ede8] dark:bg-[#080806] text-[#6b5e4e] dark:text-[#8a8278] border-t border-black/[0.06] dark:border-[#fff8dc]/[0.04]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-8 md:gap-12">
          {/* Brand & one-line description */}
          <div className="space-y-3 max-w-sm">
            <Link href="/" className="text-xl font-bold tracking-tight inline-block">
              <span className="text-[#1a1208] dark:text-[#f5f0e8]">Bokra</span>
              <span className="text-[#b8943d] dark:text-[#c9a84c]">Stay</span>
            </Link>
            <p className="text-sm leading-relaxed text-[#6b5e4e] dark:text-[#8a8278]">
              Short-term home and apartment rentals in Hossana and across Ethiopia.
            </p>
          </div>

          {/* Links */}
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <Link
              href="/properties"
              className="text-[#6b5e4e] dark:text-[#8a8278] hover:text-[#b8943d] dark:hover:text-[#c9a84c] transition-colors"
            >
              Browse properties
            </Link>
            <Link
              href="/register?role=HOST"
              className="text-[#6b5e4e] dark:text-[#8a8278] hover:text-[#b8943d] dark:hover:text-[#c9a84c] transition-colors"
            >
              List your property
            </Link>
            <Link
              href="/#how-it-works"
              className="text-[#6b5e4e] dark:text-[#8a8278] hover:text-[#b8943d] dark:hover:text-[#c9a84c] transition-colors"
            >
              How it works
            </Link>
            <a
              href="mailto:support@bokrastay.com"
              className="text-[#6b5e4e] dark:text-[#8a8278] hover:text-[#b8943d] dark:hover:text-[#c9a84c] transition-colors"
            >
              Contact
            </a>
          </nav>
        </div>

        <div className="mt-10 pt-8 border-t border-black/[0.06] dark:border-[#fff8dc]/[0.04] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#9b8e7e] dark:text-[#524d47]">
          <p>© {new Date().getFullYear()} Bokra Stay. All rights reserved.</p>
          <p>support@bokrastay.com · Hossana, Ethiopia</p>
        </div>
      </div>
    </footer>
  );
}
