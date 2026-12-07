import "server-only";

import { createEmailProvider, type EmailProvider } from "@/lib/email/email-provider";
import { describeRequest, bookingCopyFilename, type BookingCopyInput } from "@/lib/cny-booking-pdf.server";

// Same company inbox and verified sending domain as the job-application mail, so no new secrets.
export const CNY_BOOKING_RECIPIENT = "mezzanailstudio@gmail.com";
const DEFAULT_FROM = "Mezzanail Bookings <jobs@mezzanail.com>";

function fromAddress() {
  const configured = process.env.EMAIL_FROM_ADDRESS?.trim();
  if (!configured) return DEFAULT_FROM;
  const address = /<([^>]+)>/.exec(configured)?.[1] ?? configured;
  return `Mezzanail Bookings <${address}>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export async function sendBookingCopyEmail(
  input: BookingCopyInput,
  pdf: Uint8Array,
  provider: EmailProvider = createEmailProvider(),
) {
  const { services, customer, dates } = describeRequest({ ...input, language: "en" });
  const lines = [
    `New CNY 2027 appointment request ${input.reference}`,
    "",
    `Name: ${input.request.name}`,
    `WhatsApp: ${input.request.phone}`,
    `Customer: ${customer}`,
    `People: ${input.request.people}`,
    `Services: ${services.join(", ")}`,
    `Dates: ${dates.join(" / ")}`,
    `Lucky Draw ticket: ${input.ticketRequested ? "Early Bird, to be confirmed by the team" : "none"}`,
    "",
    "The PDF is the office copy, with the terms the customer agreed to.",
    "The customer sends the request to the studio WhatsApp. It is only confirmed when we reply there.",
  ];
  const text = lines.join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#292629">${lines
    .map((line) => (line ? `<div>${escapeHtml(line)}</div>` : "<br>"))
    .join("")}</div>`;
  return provider.send({
    from: fromAddress(),
    to: CNY_BOOKING_RECIPIENT,
    subject: `New CNY booking request ${input.reference}`,
    text,
    html,
    attachments: [{ filename: bookingCopyFilename(input.reference), content: pdf }],
    idempotencyKey: `cny-booking/${input.reference}`,
  });
}
