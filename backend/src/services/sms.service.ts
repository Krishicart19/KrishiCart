import fs from 'fs';
import path from 'path';

// Sends text messages. Pick the provider with SMS_PROVIDER in backend/.env:
//   twilio  - needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (a Twilio number, e.g. +1...)
//   msg91   - needs MSG91_AUTH_KEY and MSG91_TEMPLATE_ID (a DLT-approved template with a ##code## variable). Sign-in codes
//             use MSG91_LOGIN_TEMPLATE_ID when it is set, otherwise the same template
//   console - prints the message in the server log and adds it to backend/sms-codes.log instead of sending it; for local
//             development only
// Numbers are Indian 10-digit mobile numbers, sent with the +91 country code.

export class SmsNotConfiguredError extends Error {}

// Whether texts really reach customers; the app offers SMS password resets only then
export function smsReady(): boolean {
  const env = process.env;
  const provider = (env.SMS_PROVIDER || 'console').toLowerCase();
  if (provider === 'twilio') return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);
  if (provider === 'msg91') return Boolean(env.MSG91_AUTH_KEY && env.MSG91_TEMPLATE_ID);
  return false;
}

const withCountryCode = (mobileNumber: string) => `91${mobileNumber}`;

async function sendWithTwilio(mobileNumber: string, message: string): Promise<void> {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: from } = process.env;
  if (!sid || !token || !from) throw new SmsNotConfiguredError('Twilio is selected but TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN or TWILIO_FROM is missing');

  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: `+${withCountryCode(mobileNumber)}`, From: from, Body: message }),
  });
  if (!response.ok) throw new Error(`Twilio rejected the SMS (${response.status})`);
}

// MSG91 sends from a pre-approved template, so only the code is passed, not the full message
async function sendWithMsg91(mobileNumber: string, code: string, templateId = process.env.MSG91_TEMPLATE_ID): Promise<void> {
  const authKey = process.env.MSG91_AUTH_KEY;
  if (!authKey || !templateId) throw new SmsNotConfiguredError('MSG91 is selected but MSG91_AUTH_KEY or MSG91_TEMPLATE_ID is missing');

  const response = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: { authkey: authKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ template_id: templateId, recipients: [{ mobiles: withCountryCode(mobileNumber), code }] }),
  });
  if (!response.ok) throw new Error(`MSG91 rejected the SMS (${response.status})`);
}

async function send(mobileNumber: string, message: string, code: string, msg91Template?: string): Promise<void> {
  const provider = (process.env.SMS_PROVIDER || 'console').toLowerCase();

  if (provider === 'twilio') return sendWithTwilio(mobileNumber, message);
  if (provider === 'msg91') return sendWithMsg91(mobileNumber, code, msg91Template || undefined);

  // Printing codes would let anyone with log access take over accounts, so never in production
  if (process.env.NODE_ENV === 'production') {
    throw new SmsNotConfiguredError('No SMS provider is configured; set SMS_PROVIDER in backend/.env');
  }
  const line = `[SMS to +91 ${mobileNumber}] ${message}`;
  console.log(line);
  // Easy to find while testing, also when the server's window is closed. Never committed (*.log)
  fs.appendFileSync(path.join(__dirname, '../../sms-codes.log'), `${new Date().toLocaleString('en-IN')} ${line}\n`);
}

export const SmsService = {
  async sendResetCode(mobileNumber: string, code: string): Promise<void> {
    await send(mobileNumber, `${code} is your KrishiCart password reset code. It expires in 10 minutes. Do not share it with anyone.`, code);
  },

  async sendLoginCode(mobileNumber: string, code: string): Promise<void> {
    await send(mobileNumber, `${code} is your KrishiCart sign-in code. It expires in 10 minutes. Do not share it with anyone.`, code, process.env.MSG91_LOGIN_TEMPLATE_ID);
  },
};
