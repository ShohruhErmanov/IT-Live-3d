import { describe, expect, it } from 'vitest';
import { buildRequest, type RequestFields } from './request';

const filled: RequestFields = {
  name: ' Test ',
  phone: '+998 (90) 000-00-00',
  email: '',
  ageBand: '',
  courseId: '',
  time: '',
  language: 'uz',
  note: '',
  consent: true,
};
const context = { kind: 'trial-lesson', consentVersion: 'v1', conversationId: null } as const;

describe('consultation request form', () => {
  it('sends only what was filled in', () => {
    expect(buildRequest(filled, context)).toEqual({
      request: {
        kind: 'trial-lesson',
        contactName: 'Test',
        phone: '+998900000000',
        preferredLocale: 'uz',
        consent: { accepted: true, version: 'v1' },
      },
    });
  });

  it('is not built without consent', () => {
    expect(buildRequest({ ...filled, consent: false }, context)).toEqual({
      errors: { consent: 'formConsentError' },
    });
  });

  it('names every missing or wrong field', () => {
    expect(buildRequest({ ...filled, name: ' ', phone: '' }, context)).toEqual({
      errors: { name: 'formNameError', phone: 'formContactError' },
    });
    expect(buildRequest({ ...filled, phone: '90 000 00 00', email: 'x' }, context)).toEqual({
      errors: { phone: 'formPhoneError', email: 'formEmailError' },
    });
  });
});
