import { Zap, AlertTriangle } from "lucide-react";

const RateLimitedUI = () => {
  return (
    <div className="max-w-6xl px-3 py-4 mx-auto sm:px-4 sm:py-8 animate-fade-in">
      {/* Container: Glass effect border, soft gradient background, and explicit border pairing */}
      <div className="relative overflow-hidden border shadow-lg bg-gradient-to-br from-error/5 to-warning/5 border-error/20 rounded-2xl shadow-error/5">
        
        {/* Subtle decorative background accent blur */}
        <div className="absolute top-0 right-0 w-24 h-24 -mt-4 -mr-4 rounded-full pointer-events-none bg-error/10 blur-xl" />

        <div className="flex flex-col items-center gap-4 p-4 sm:gap-6 sm:p-8 md:flex-row">
          
          {/* Animated Icon Ring */}
          <div className="relative flex-shrink-0">
            <div className="absolute inset-0 duration-1000 rounded-full opacity-25 bg-error/20 animate-ping" />
            <div className="relative flex items-center justify-center p-3 border rounded-full sm:p-4 bg-error/10 text-error border-error/20">
              <Zap className="w-6 h-6 fill-current sm:w-8 sm:h-8" />
            </div>
          </div>

          {/* Typography block with standard semantic text-base scaling */}
          <div className="flex-1 space-y-1.5 text-center md:text-left">
            <div className="flex flex-col items-center justify-center gap-2 sm:flex-row md:justify-start">
              <h3 className="text-lg font-extrabold tracking-tight sm:text-xl text-base-content">
                Rate Limit Exceeded
              </h3>
              <span className="gap-1 font-semibold text-white badge badge-error badge-sm">
                <AlertTriangle size={10} /> 429 Error
              </span>
            </div>
            
            <p className="max-w-2xl text-sm leading-relaxed sm:text-base text-base-content/80">
              You are executing actions faster than our firewall rules allow. Your current activity stream has been briefly queued to prevent service disruption.
            </p>
            
            <p className="pt-1 text-xs font-semibold tracking-wide uppercase text-base-content/40">
              Connection will automatically clear in a few seconds.
            </p>
          </div>

        </div>
      </div>
    </div>
  );
};

export default RateLimitedUI;
