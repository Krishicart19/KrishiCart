// Sends text messages. Pick the provider with SMS_PROVIDER in backend/.env:
//   twilio  - needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (a Twilio number, e.g. +1...)
//   msg91   - needs MSG91_AUTH_KEY and MSG91_TEMPLATE_ID (a DLT-approved template with a ##code## variable)
//   console - prints the message in the server log instead of sending it; for local development only
// Numbers are Indian 10-digit mobile numbers, sent with the +91 country code.

export class SmsNotConfiguredError extends Error {}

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
async function sendWithMsg91(mobileNumber: string, code: string): Promise<void> {
  const { MSG91_AUTH_KEY: authKey, MSG91_TEMPLATE_ID: templateId } = process.env;
  if (!authKey || !templateId) throw new SmsNotConfiguredError('MSG91 is selected but MSG91_AUTH_KEY or MSG91_TEMPLATE_ID is missing');

  const response = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: { authkey: authKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ template_id: templateId, recipients: [{ mobiles: withCountryCode(mobileNumber), code }] }),
  });
  if (!response.ok) throw new Error(`MSG91 rejected the SMS (${response.status})`);
}

export const SmsService = {
  async sendResetCode(mobileNumber: string, code: string): Promise<void> {
    const message = `${code} is your KrishiCart password reset code. It expires in 10 minutes. Do not share it with anyone.`;
    const provider = (process.env.SMS_PROVIDER || 'console').toLowerCase();

    if (provider === 'twilio') return sendWithTwilio(mobileNumber, message);
    if (provider === 'msg91') return sendWithMsg91(mobileNumber, code);

    // Printing codes would let anyone with log access take over accounts, so never in production
    if (process.env.NODE_ENV === 'production') {
      throw new SmsNotConfiguredError('No SMS provider is configured; set SMS_PROVIDER in backend/.env');
    }
    console.log(`[SMS to +91 ${mobileNumber}] ${message}`);
  },
};
