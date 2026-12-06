
const isLocalDevelopmentOrigin = (origin) => {
  try {
    const url = new URL(origin);
    return (
      ['localhost', '127.0.0.1'].includes(url.hostname) &&
      ['http:', 'https:'].includes(url.protocol)
    );
  } catch {
    return false;
  }
};

const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'https://studysync.art',
  'https://www.studysync.art',
];

const corsOptions = {
  origin: (origin, callback) => {
    const isAllowed =
      !origin ||
      allowedOrigins.includes(origin) ||
      (process.env.NODE_ENV !== 'production' &&
        isLocalDevelopmentOrigin(origin));

    callback(
      isAllowed ? null : new Error('Origin is not allowed by CORS'),
      isAllowed
    );
  },
  credentials: true,
};

module.exports = corsOptions;
