import "server-only";

import PDFDocument from "pdfkit/js/pdfkit.standalone";
import settings from "@/config/cny-booking.json";
import { formatSlotTime, weekdayIndex, type ValidRequest } from "@/lib/cny-booking.mjs";
import { loadPdfAssets, pdfSafeText } from "@/lib/job/pdf";

// Office copy of one CNY booking request, kept in case a customer later disputes what was sent
// or agreed. English or Chinese text follows the language the customer used on the page.
const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const WIDTH = A4.width - MARGIN * 2;
const FONT = "NotoSansSC";
const INK = "#292629";
const MUTED = "#665E5E";
const RED = "#8e0408";
const LINE = "#D2C2B8";

export type CopyLanguage = "en" | "zh";

export type BookingCopyInput = {
  reference: string;
  receivedAt: Date;
  language: CopyLanguage;
  request: ValidRequest;
  ticketRequested: boolean;
};

export function bookingCopyFilename(reference: string) {
  return `Mezzanail-CNY-Request-${reference}.pdf`;
}

function receivedDisplay(date: Date) {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    dateStyle: "long",
    timeStyle: "medium",
    hour12: true,
  }).format(date);
}

export function describeRequest(input: BookingCopyInput) {
  const copy = settings.copy[input.language];
  const services = input.request.services.map((id) => {
    const entry = settings.services.find((service) => service.id === id);
    return entry ? entry[input.language] : id;
  });
  const customer = settings.customerTypes.find((type) => type.id === input.request.customerType);
  const dates = input.request.choices.map((choice) => {
    const [, month, day] = choice.date.split("-").map(Number);
    const weekday = copy.weekdays[weekdayIndex(choice.date)];
    return input.language === "zh"
      ? `${choice.date}（${month} 月 ${day} 日，周${weekday}）${formatSlotTime(choice.time)}`
      : `${choice.date} (${weekday}) ${formatSlotTime(choice.time)}`;
  });
  return { copy, services, customer: customer ? customer[input.language] : input.request.customerType, dates };
}

export async function generateBookingCopyPdf(input: BookingCopyInput): Promise<Uint8Array> {
  const { font, logo } = await loadPdfAssets();
  const { copy, services, customer, dates } = describeRequest(input);
  const zh = input.language === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);

  const document = new PDFDocument({
    size: "A4",
    margins: { top: MARGIN, right: MARGIN, bottom: 54, left: MARGIN },
    compress: true,
    info: {
      Title: `Mezzanail CNY 2027 appointment request ${input.reference}`,
      Author: "Mezzanail Nail Studio",
      Subject: "CNY 2027 appointment request (office copy)",
      CreationDate: input.receivedAt,
    },
  });
  document.registerFont(FONT, font);
  const chunks: Buffer[] = [];
  document.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  document.font(FONT);

  const text = (value: string, size: number, color = INK, options: { align?: "left" | "right" | "center" } = {}) => {
    document.font(FONT).fontSize(size).fillColor(color).text(pdfSafeText(value), MARGIN, document.y, {
      width: WIDTH,
      lineGap: 2,
      ...options,
    });
  };
  const rule = () => {
    document.moveDown(0.4);
    document.moveTo(MARGIN, document.y).lineTo(MARGIN + WIDTH, document.y).lineWidth(0.6).strokeColor(LINE).stroke();
    document.moveDown(0.6);
  };

  document.image(logo, MARGIN, MARGIN - 6, { width: 46 });
  document.y = MARGIN;
  text("Mezzanail Nail Studio", 11, MUTED, { align: "right" });
  text(t("Office copy, CNY 2027 appointment request", "内部存档副本：2027 新年美甲预约申请"), 10, MUTED, { align: "right" });
  document.y = MARGIN + 58;
  text(t("CNY 2027 appointment request", "2027 新年美甲预约申请"), 20, RED);
  document.moveDown(0.3);
  text(`${t("Reference", "申请编号")}: ${input.reference}`, 12);
  text(`${t("Received (Malaysia time)", "收到时间（马来西亚时间）")}: ${receivedDisplay(input.receivedAt)}`, 11, MUTED);
  rule();

  const rows: [string, string][] = [
    [t("Name", "姓名"), input.request.name],
    [t("WhatsApp number", "WhatsApp 号码"), input.request.phone],
    [t("Customer", "客人类型"), customer],
    [t("Services", "服务"), services.join(", ")],
    [t("People", "人数"), String(input.request.people)],
    [t("Preferred date and time", "想预约的日期和时间"), dates.join("\n")],
    [
      t("Lucky Draw ticket", "幸运抽奖券"),
      input.ticketRequested
        ? t("Early Bird ticket requested. To be confirmed by the team with the appointment.", "已申请早鸟抽奖券，由团队在确认预约时一并确认。")
        : t("Not included (Early Bird period ended).", "不附带（早鸟期已结束）。"),
    ],
  ];
  for (const [label, value] of rows) {
    const top = document.y;
    document.font(FONT).fontSize(10).fillColor(MUTED).text(pdfSafeText(label), MARGIN, top, { width: 150 });
    const afterLabel = document.y;
    document.font(FONT).fontSize(11).fillColor(INK).text(pdfSafeText(value), MARGIN + 160, top, { width: WIDTH - 160, lineGap: 2 });
    document.y = Math.max(afterLabel, document.y) + 6;
  }
  rule();

  text(t("Customer agreement recorded at submission", "提交时记录的客人同意事项"), 12, RED);
  document.moveDown(0.3);
  text(`[x] ${copy.acceptTerms}`, 10.5);
  text(`[x] ${copy.consent}`, 10.5);
  document.moveDown(0.3);
  text(
    t(
      "Both boxes must be ticked before the form can be sent. The customer then sent this request to the studio WhatsApp. This request is not a confirmed booking; a time is confirmed only when the team replies on WhatsApp.",
      "两个勾选框都必须勾选，表格才能发送。客人随后把这份申请发到了店里的 WhatsApp。此申请不是已确认的预约，要等团队在 WhatsApp 回复确认后才生效。",
    ),
    9.5,
    MUTED,
  );
  rule();

  text(copy.termsTitle, 12, RED);
  document.moveDown(0.3);
  copy.terms.forEach((term, index) => {
    text(`${index + 1}. ${term.title}`, 10.5);
    text(term.body, 9.5, MUTED);
    document.moveDown(0.35);
  });

  document.end();
  return new Uint8Array(await done);
}
