// import Link from 'next/link';

// export default function Navbar() {
//   return (
//     <nav className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3 sm:py-4 flex justify-between items-center shadow-sm sticky top-0 z-50">
//       {/* Brand Logo */}
//       <div className="text-lg sm:text-xl font-bold text-purple-600 tracking-tight flex-shrink-0">
//         AuraFit
//       </div>

//       {/* Navigation Links - Hide on mobile, show on sm and up */}
//       <div className="hidden sm:flex gap-2 md:gap-6 text-xs sm:text-sm font-medium text-gray-600 items-center">
//         <Link href="/" className="hover:text-purple-600 transition-colors px-1">Home</Link>
//         <Link href="/generate" className="hover:text-purple-600 transition-colors px-1">Generate</Link>
//         <Link href="/explore" className="hover:text-purple-600 transition-colors px-1">Explore</Link>
//         <Link href="/products" className="hover:text-purple-600 transition-colors px-1">Products</Link>
//         <Link href="/history" className="hover:text-purple-600 transition-colors px-1">History</Link>
//         <Link href="/health" className="hover:text-purple-600 transition-colors px-1">Health</Link>
//       </div>

//       {/* Mobile Navigation - Show on mobile only */}
//       <div className="sm:hidden flex gap-1 text-xs font-medium text-gray-600">
//         <Link href="/" className="hover:text-purple-600 transition-colors px-1.5">H</Link>
//         <Link href="/generate" className="hover:text-purple-600 transition-colors px-1.5">G</Link>
//         <Link href="/explore" className="hover:text-purple-600 transition-colors px-1.5">E</Link>
//         <Link href="/products" className="hover:text-purple-600 transition-colors px-1.5">P</Link>
//         <Link href="/history" className="hover:text-purple-600 transition-colors px-1.5">His</Link>
//         <Link href="/health" className="hover:text-purple-600 transition-colors px-1.5">He</Link>
//       </div>

//       {/* Visual Nice Mode Toggle (Non-functional for now) - Responsive sizing */}
//       <div className="hidden sm:flex items-center gap-1 sm:gap-2 bg-gray-100 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-medium text-gray-700 flex-shrink-0">
//         <span>💖 Nice Mode</span>
//         <input
//           type="checkbox"
//           disabled
//           className="toggle-checkbox cursor-not-allowed accent-purple-600"
//         />
//       </div>

//       {/* Mobile Nice Mode - Simple toggle */}
//       <div className="sm:hidden flex items-center gap-1 bg-gray-100 px-2 py-1 rounded-full text-xs font-medium text-gray-700 flex-shrink-0">
//         <span>💖</span>
//         <input
//           type="checkbox"
//           disabled
//           className="toggle-checkbox cursor-not-allowed accent-purple-600"
//         />
//       </div>

//     </nav>
//   );
// }

import Link from 'next/link';
import {
  Home,
  Sparkles,
  Compass,
  ShoppingBag,
  History,
  Activity
} from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3 sm:py-4 flex justify-between items-center shadow-sm sticky top-0 z-50">
      {/* Brand Logo */}
      <div className="text-lg sm:text-xl font-bold text-purple-600 tracking-tight flex-shrink-0">
        AuraFit
      </div>

      {/* Desktop Navigation Links - Show on sm and up */}
      <div className="hidden sm:flex gap-2 md:gap-6 text-sm font-medium text-gray-600 items-center">
        <Link href="/" className="hover:text-purple-600 transition-colors px-1">Home</Link>
        <Link href="/generate" className="hover:text-purple-600 transition-colors px-1">Generate</Link>
        <Link href="/explore" className="hover:text-purple-600 transition-colors px-1">Explore</Link>
        <Link href="/products" className="hover:text-purple-600 transition-colors px-1">Products</Link>
        <Link href="/history" className="hover:text-purple-600 transition-colors px-1">History</Link>
        <Link href="/health" className="hover:text-purple-600 transition-colors px-1">Health</Link>
      </div>

      {/* Mobile Navigation - Show icons on mobile only */}
      <div className="sm:hidden flex items-center gap-3 text-gray-600">
        <Link href="/" aria-label="Home" className="hover:text-purple-600 transition-colors">
          <Home className="w-5 h-5" />
        </Link>
        <Link href="/generate" aria-label="Generate" className="hover:text-purple-600 transition-colors">
          <Sparkles className="w-5 h-5" />
        </Link>
        <Link href="/explore" aria-label="Explore" className="hover:text-purple-600 transition-colors">
          <Compass className="w-5 h-5" />
        </Link>
        <Link href="/products" aria-label="Products" className="hover:text-purple-600 transition-colors">
          <ShoppingBag className="w-5 h-5" />
        </Link>
        <Link href="/history" aria-label="History" className="hover:text-purple-600 transition-colors">
          <History className="w-5 h-5" />
        </Link>
        <Link href="/health" aria-label="Health" className="hover:text-purple-600 transition-colors">
          <Activity className="w-5 h-5" />
        </Link>
      </div>

      {/* Desktop Nice Mode Toggle */}
      <div className="hidden sm:flex items-center gap-2 bg-gray-100 px-3 py-1.5 rounded-full text-xs font-medium text-gray-700 flex-shrink-0">
        <span>💖 Nice Mode</span>
        <input
          type="checkbox"
          disabled
          className="toggle-checkbox cursor-not-allowed accent-purple-600"
        />
      </div>

      {/* Mobile Nice Mode - Compact toggle */}
      <div className="sm:hidden flex items-center gap-1 bg-gray-100 px-2 py-1 rounded-full text-xs font-medium text-gray-700 flex-shrink-0">
        <span>💖</span>
        <input
          type="checkbox"
          disabled
          className="toggle-checkbox cursor-not-allowed accent-purple-600"
        />
      </div>
    </nav>
  );
}