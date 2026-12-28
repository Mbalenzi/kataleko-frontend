export type PaymentMethod = 'MTN_MOMO' | 'AIRTEL_MONEY' | 'MPESA_DARAJA';

export const METHODS: {
  id: PaymentMethod;
  label: string;
  country: string;
  prefix: string;
  placeholder: string;
  hint: string;
}[] = [
  {
    id: 'MTN_MOMO',
    label: 'MTN MoMo',
    country: 'Uganda',
    prefix: '256',
    placeholder: '0772 123 456',
    hint: 'MTN Uganda number — sent as 2567XXXXXXXX',
  },
  {
    id: 'AIRTEL_MONEY',
    label: 'Airtel Money',
    country: 'Uganda',
    prefix: '256',
    placeholder: '0702 123 456',
    hint: 'Airtel Uganda number — sent as 2567XXXXXXXX',
  },
  {
    id: 'MPESA_DARAJA',
    label: 'M-Pesa',
    country: 'Kenya',
    prefix: '254',
    placeholder: '0712 345 678',
    hint: 'Safaricom Kenya number — sent as 2547XXXXXXXX',
  },
];

export function normalizePhone(method: PaymentMethod, raw: string): string | null {
  const meta = METHODS.find((m) => m.id === method);
  if (!meta) return null;
  let d = raw.replace(/[\s\-()+]/g, '');
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('0')) d = meta.prefix + d.slice(1);
  else if (!d.startsWith(meta.prefix)) d = meta.prefix + d;
  if (d.length !== 12 || !d.startsWith(meta.prefix)) return null;
  return d;
}