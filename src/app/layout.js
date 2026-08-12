import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from '@/app/components/Navbar';

export const metadata = {
  title: 'AuraFit - Vibe to Cart',
  description: 'AI-powered outfit and vibe generator',
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});


export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${geistSans.className} bg-gray-50 min-h-screen text-gray-900`}>
        {/* Persistent Navigation */}
        <Navbar />

        {/* Dynamic Page Content - Mobile-first responsive padding */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
