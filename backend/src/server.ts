import app from './app';
import { envConfig } from './config/env.config';

const PORT = envConfig.port;

app.listen(PORT, envConfig.host, () => {
  console.log(
    `[MXH_HSSV Backend] Listening on http://${envConfig.host}:${PORT} (mode: ${envConfig.nodeEnv})`
  );
  if (envConfig.authDemoMode) {
    console.warn(
      '[MXH_HSSV Backend] AUTH_DEMO_MODE=true (local loopback demonstration only; fixed OTP 123456 for newly registered demo accounts)'
    );
  }
});
