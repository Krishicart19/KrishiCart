import 'dotenv/config';
import { initializeDatabase } from './config/database';
import { createApp } from './app';
import { VoiceService } from './services/voice.service';
import { otpRequired } from './services/auth.service';

const PORT = process.env.PORT || 3001;

initializeDatabase()
  .then(() => {
    createApp().listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      if (!otpRequired()) console.warn('Customers sign in without an SMS code (OTP_REQUIRED=false in backend/.env)');
      // Loading takes several seconds, so the first customer to speak doesn't wait for it
      VoiceService.prepare();
    });
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
