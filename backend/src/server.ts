import app from './app';
import { envConfig } from './config/env.config';

const PORT = envConfig.port;

app.listen(PORT, envConfig.host, () => {
  console.log(
    `[MXH_HSSV Backend] Listening on http://${envConfig.host}:${PORT} (mode: ${envConfig.nodeEnv})`
  );
});
