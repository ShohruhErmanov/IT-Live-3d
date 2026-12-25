import type { ProviderStatus } from '@itla/shared-types';

const KIND: Record<ProviderStatus['kind'], string> = {
  llm: 'Til modeli',
  embedding: "Ma'no bo'yicha qidiruv",
  'speech-to-text': 'Ovozni matnga aylantirish',
  'text-to-speech': 'Matnni ovozga aylantirish',
};
/** Takes both spellings: `text-to-speech` and the database's `TEXT_TO_SPEECH`. */
export const kindName = (kind: string) =>
  KIND[kind.toLowerCase().replaceAll('_', '-') as ProviderStatus['kind']] ?? kind;

const REASON: Record<string, string> = {
  ok: 'Ishladi',
  blocked: "Javob tekshiruvdan o'tmadi, ko'rsatilmadi",
  timeout: 'Vaqtida javob bermadi',
  'rate-limited': "So'rovlar chegarasi tugagan, birozdan keyin qayta urinib ko'ring",
  refused: 'Model javob berishdan bosh tortdi',
  'invalid-output': "Model javobi noto'g'ri shaklda keldi",
  auth: "Kalit yoki token noto'g'ri",
  quota: "Hisobdagi belgilar yoki mablag' tugagan",
  'not-found': 'Bunday ovoz yoki model topilmadi, identifikatorni tekshiring',
  'invalid-request': "Xizmat so'rovni qabul qilmadi: ovoz, model yoki sozlama bir-biriga mos emas",
  unavailable: "Xizmat ishlamayapti yoki ulanib bo'lmadi",
  'chat-not-found': "Bot bu chatga yoza olmaydi: chat raqami noto'g'ri yoki bot qo'shilmagan",
  'public-chat': 'Kanal yoki ochiq guruh: xabar yuborilmaydi',
  rejected: 'Telegram xabarni qabul qilmadi',
};
export const reasonText = (reason: string) => REASON[reason] ?? reason;
