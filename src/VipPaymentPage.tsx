import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AppSettings,
  createVipPaymentRequest,
  parseIntPrice,
} from './supabaseClient';

export type VipTariffKey = '1 oy' | '3 oy' | '1 yil';

interface VipTariffOption {
  key: VipTariffKey;
  title: string;
  priceLabel: string;
  priceNumeric: number;
  badge?: string;
  sublabel: string;
}

interface VipPaymentPageProps {
  settings: AppSettings;
  userPhone: string;
  userTelegram?: string;
  initialTariff?: VipTariffKey | null;
  onClose: () => void;
  onServerStatusChange?: (connected: boolean) => void;
  onSubmitted?: (message: string) => void;
}

const VIP_BENEFITS = [
  'Cheksiz AI tahlil',
  'Robot signallar',
  'Razgon ogohlantirish Telegramga',
  'Depozit Razgon rejasi',
  'Barcha strategiyalar',
];

function formatSummaSpace(n: number): string {
  return n.toLocaleString('uz-UZ').replace(/,/g, ' ') + " so'm";
}

function normalizeTelegramHandle(raw?: string): string {
  const cleaned = String(raw || '@Misterio9193').trim().replace(/^https?:\/\/t\.me\//i, '');
  const handle = cleaned.replace(/^@+/, '').split(/[/?#]/)[0];
  return handle || 'Misterio9193';
}

export default function VipPaymentPage({
  settings,
  userPhone,
  userTelegram,
  initialTariff = null,
  onClose,
  onServerStatusChange,
  onSubmitted,
}: VipPaymentPageProps) {
  const tariffs: VipTariffOption[] = [
    {
      key: '1 oy',
      title: '1 oy',
      priceNumeric: parseIntPrice(settings.vip_1oy, 99000),
      priceLabel: formatSummaSpace(parseIntPrice(settings.vip_1oy, 99000)),
      sublabel: '30 kunlik to‘liq kirish',
    },
    {
      key: '3 oy',
      title: '3 oy',
      priceNumeric: parseIntPrice(settings.vip_3oy, 249000),
      priceLabel: formatSummaSpace(parseIntPrice(settings.vip_3oy, 249000)),
      badge: 'ENG OMMABOP',
      sublabel: '90 kunlik chegirmali tarif',
    },
    {
      key: '1 yil',
      title: '1 yil',
      priceNumeric: parseIntPrice(settings.vip_1yil, 799000),
      priceLabel: formatSummaSpace(parseIntPrice(settings.vip_1yil, 799000)),
      badge: 'ENG FOYDALI',
      sublabel: '365 kunlik VIP kirish',
    },
  ];

  const [selectedTariffKey, setSelectedTariffKey] = useState<VipTariffKey | null>(initialTariff);
  const [copiedCard, setCopiedCard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedTariff = selectedTariffKey
    ? tariffs.find((t) => t.key === selectedTariffKey) || tariffs[0]
    : null;

  const cardNumber = (settings.card_number || '').trim();
  const cardOwner = (settings.card_owner || '').trim();
  const tgHandle = normalizeTelegramHandle(
    settings.telegram_username || settings.payment_telegram || '@Misterio9193'
  );

  const prefilledText = selectedTariff
    ? `Salom, FOREX GENIUS UZ VIP sotib oldim. Tarif: ${selectedTariff.key}, Summa: ${selectedTariff.priceNumeric}, Telefonim: ${userPhone || 'kiritilmagan'}`
    : '';
  const telegramUrl = `https://t.me/${tgHandle}?text=${encodeURIComponent(prefilledText)}`;

  const handleCopyCard = () => {
    if (!cardNumber) return;
    const rawDigits = cardNumber.replace(/\s+/g, '');
    navigator.clipboard.writeText(rawDigits);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2000);
  };

  const handleConfirmPaid = async () => {
    if (!selectedTariff) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await createVipPaymentRequest({
        phone: userPhone || '',
        telegram: userTelegram || '',
        tarif: selectedTariff.key,
        amount: selectedTariff.priceNumeric,
      });
      if (onServerStatusChange && res.serverConnected) {
        onServerStatusChange(true);
      }
      setSubmitted(true);
      if (onSubmitted) {
        onSubmitted("To'lov so'rovingiz yuborildi! Chekni Telegramga yuboring, 5-10 daqiqada VIP ochiladi.");
      }
    } catch {
      setErrorMsg("So'rovni yuborishda xatolik yuz berdi. Qayta urinib ko'ring.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl overflow-y-auto px-4 py-6 flex items-start sm:items-center justify-center">
      <div className="w-full max-w-md bg-zinc-950 border border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl shadow-amber-500/10 relative space-y-5 animate-fadeIn my-auto">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          {selectedTariff ? (
            <button
              type="button"
              onClick={() => {
                setSelectedTariffKey(null);
                setSubmitted(false);
                setErrorMsg('');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-amber-400 text-xs font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Orqaga
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-400">
              <Crown className="w-4 h-4" /> VIP OBUNA
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            aria-label="Yopish"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ================= VIEW 1: 3 TARIFFS ================= */}
        {!selectedTariff && (
          <div className="space-y-4">
            <div className="text-center space-y-1.5">
              <div className="w-14 h-14 mx-auto bg-gradient-to-tr from-amber-500 via-yellow-300 to-purple-500 rounded-2xl p-[2px] shadow-lg shadow-amber-500/25 flex items-center justify-center">
                <div className="w-full h-full bg-black rounded-2xl flex items-center justify-center">
                  <Award className="w-7 h-7 text-amber-400" />
                </div>
              </div>
              <h2 className="text-xl font-black bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 bg-clip-text text-transparent">
                VIP Tariflar
              </h2>
              <p className="text-xs text-zinc-400">
                Barcha AI tahlil, Robot va Razgon imkoniyatlarini cheksiz oching
              </p>
            </div>

            <div className="space-y-3">
              {tariffs.map((tariff) => (
                <div
                  key={tariff.key}
                  className={`relative rounded-2xl p-4 border space-y-3 transition-all ${
                    tariff.key === '3 oy'
                      ? 'bg-gradient-to-br from-amber-500/15 via-purple-950/30 to-zinc-950 border-amber-400/60 shadow-lg shadow-amber-500/15'
                      : 'bg-zinc-900/80 border-zinc-800 hover:border-amber-500/40'
                  }`}
                >
                  {tariff.badge && (
                    <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-wider bg-gradient-to-r from-amber-500 to-yellow-300 text-black shadow">
                      {tariff.badge}
                    </span>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-white">{tariff.title}</h3>
                      <p className="text-[11px] text-zinc-400">{tariff.sublabel}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-amber-400 font-mono block leading-tight">
                        {tariff.priceLabel}
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-1.5 border-t border-zinc-800/80 pt-3">
                    {VIP_BENEFITS.map((benefit) => (
                      <li key={benefit} className="flex items-center gap-2 text-xs text-zinc-200 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTariffKey(tariff.key);
                      setSubmitted(false);
                      setErrorMsg('');
                    }}
                    className={`w-full py-3 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 ${
                      tariff.key === '3 oy'
                        ? 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 text-black shadow-lg shadow-amber-500/25 hover:opacity-95'
                        : 'bg-gradient-to-r from-amber-500 to-amber-300 text-black hover:opacity-95'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Sotib olish
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs font-bold rounded-xl transition-colors"
            >
              Yopish
            </button>
          </div>
        )}

        {/* ================= VIEW 2: PAYMENT SCREEN ================= */}
        {selectedTariff && (
          <div className="space-y-4">
            {/* Big gold selected tariff & amount */}
            <div className="bg-gradient-to-br from-amber-500/20 via-purple-950/35 to-zinc-950 border border-amber-400/60 rounded-2xl p-5 text-center space-y-1 shadow-lg shadow-amber-500/15">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Tanlangan tarif: {selectedTariff.title}
              </span>
              <div className="text-3xl font-black font-mono bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-500 bg-clip-text text-transparent">
                {selectedTariff.priceLabel}
              </div>
              <span className="text-[10px] text-zinc-400 block">{selectedTariff.sublabel}</span>
            </div>

            {/* Card number & owner from server */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-zinc-400 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-amber-400" /> To'lov kartasi
                </span>
                {cardNumber && (
                  <button
                    type="button"
                    onClick={handleCopyCard}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-black flex items-center gap-1 hover:bg-amber-500/25 transition-colors"
                  >
                    {copiedCard ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Nusxalandi
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Nusxalash
                      </>
                    )}
                  </button>
                )}
              </div>

              {cardNumber ? (
                <div className="space-y-1">
                  <div className="text-lg sm:text-xl font-black font-mono tracking-wider text-white break-all">
                    {cardNumber}
                  </div>
                  {cardOwner && (
                    <div className="text-xs font-semibold text-amber-300/90">
                      Karta egasi: <span className="text-white">{cardOwner}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200 font-medium">
                  Karta raqami admin tomonidan hali kiritilmagan. Chek va karta ma'lumotlari uchun quyidagi Telegram tugmasidan yozing.
                </div>
              )}
            </div>

            {/* 4 Steps in Uzbek */}
            <div className="bg-zinc-900/70 border border-purple-500/30 rounded-2xl p-4 space-y-2.5">
              <h4 className="text-xs font-black text-amber-400 uppercase tracking-wider">
                To'lov bosqichlari
              </h4>
              {[
                'Kartaga pul tashlang',
                'Chek skrinshotini oling',
                'Telegramga yuboring',
                '5-10 daqiqada VIP ochiladi',
              ].map((stepText, idx) => (
                <div key={idx} className="flex items-center gap-2.5 text-xs text-zinc-200 font-medium">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{stepText}</span>
                </div>
              ))}
            </div>

            {/* Confirmation banner after clicking "To'lov qildim" */}
            {submitted && (
              <div className="bg-emerald-500/15 border border-emerald-500/50 rounded-2xl p-4 flex items-start gap-2.5 text-xs font-bold text-emerald-300">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  So'rovingiz saqlandi! Endi chek skrinshotini Telegramga yuboring — 5-10 daqiqada VIP ochiladi.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="bg-red-500/15 border border-red-500/40 rounded-xl p-3 text-xs font-bold text-red-300 text-center">
                {errorMsg}
              </div>
            )}

            {/* Action buttons */}
            <div className="space-y-2.5">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 bg-gradient-to-r from-sky-500 to-blue-600 hover:opacity-95 text-white font-black text-xs rounded-xl shadow-lg shadow-sky-500/20 flex items-center justify-center gap-2 transition-opacity"
              >
                <Send className="w-4 h-4" /> Chekni Telegramga yuborish
              </a>

              <button
                type="button"
                disabled={submitting || submitted}
                onClick={handleConfirmPaid}
                className={`w-full py-3.5 font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${
                  submitted
                    ? 'bg-emerald-500/25 border border-emerald-500/50 text-emerald-300 cursor-default'
                    : 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 text-black shadow-amber-500/25 hover:opacity-95 disabled:opacity-60'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submitted
                    ? "So'rov yuborilgan ✓"
                    : submitting
                    ? 'Yuborilmoqda...'
                    : "To'lov qildim"}
                </span>
              </button>
            </div>

            <div className="text-center text-[11px] text-zinc-500">
              Telegram: <span className="font-mono text-amber-300">@{tgHandle}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
