import ratelimit from "../config/upstash.js";

const rateLimiter = async (req, res, next)=> {
    try {
        const { success } = await ratelimit.limit(req.user?.id || req.ip)
        if (!success) {
            return res.status(429).json({ message: "Too many requests, Please Try Again Later" });
        }

        next();
    } catch (error) {
        console.log("Rate Limit Error", error);
        next(error);
    }
    
};

export default rateLimiter;