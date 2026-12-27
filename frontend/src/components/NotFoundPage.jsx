import { Link } from "react-router";
import { useDocumentSeo } from "../lib/seo";

const NotFoundPage = () => {
  useDocumentSeo({
    title: "Page Not Found — MindVault",
    description: "The requested MindVault page could not be found.",
    robots: "noindex, nofollow",
  });
  return (
    <div className="relative flex flex-col items-center justify-center min-h-[100dvh] px-4 overflow-hidden select-none bg-slate-950 text-slate-100">
  {/* 🌌 Background Image Layer */}
  <img 
    src="/not_found_page.avif" 
    alt="Page Not Found Background" 
    className="absolute inset-0 object-cover w-full h-full opacity-100 pointer-events-none"
  />

  {/* 🎛 Dark Backdrop Overlay to ensure text stays highly readable */}
  <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/40 via-black/60 to-black/70" />

  {/* 📝 Content Layer (Positioned safely above the background grid) */}
  <div className="relative z-10 flex flex-col items-center w-full max-w-md p-6 text-center border shadow-2xl sm:p-8 backdrop-blur-sm bg-black/30 rounded-2xl border-slate-50/10">
    
    <h1 className="mb-3 text-3xl font-extrabold tracking-tight text-white sm:text-5xl drop-shadow-md">
      404 - Not Found
    </h1>
    
    <p className="mb-6 text-sm leading-relaxed text-slate-300 sm:text-base drop-shadow">
      The mind vault link you are looking for does not exist or has been permanently deleted. Let's get you back to safety.
    </p>

    <Link 
      to="/" 
      className="inline-flex items-center justify-center px-6 py-3 text-sm font-bold transition-all duration-200 bg-yellow-400 rounded-lg shadow-lg hover:bg-yellow-300 active:scale-95 text-slate-950 shadow-yellow-500/10 focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:ring-offset-2 focus:ring-offset-slate-950"
    >
      Return to MindVault
    </Link>
  </div>
</div>

  );
};
export default NotFoundPage;