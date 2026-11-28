// Builds a printable invoice and opens the system print dialog
// ("Enregistrer au format PDF" on web, iOS and Android).
import * as Print from 'expo-print';
import type { Invoice, OrderItem } from './database.types';

// Invoices are issued in French (legal document), whatever the app language.
interface Party { display_name?: string | null; location?: string | null }

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const euros = (cents: number) => (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export function invoiceHtml(inv: Invoice, buyer: Party, seller: Party): string {
  const items = (inv.items as unknown as OrderItem[]) ?? [];
  const rows = items.map((it) => {
    const qty = it.quantity ?? it.qty ?? 1;
    const unit = it.unit_price ?? it.price ?? 0;
    return `<tr><td>${esc(it.title)}</td><td class="n">${qty}</td><td class="n">${euros(unit)}</td><td class="n">${euros(unit * qty)}</td></tr>`;
  }).join('');
  const rate = (Number(inv.commission_rate) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(inv.invoice_number)}</title>
<style>
  body { font: 13px/1.5 -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #17151f; margin: 40px; }
  h1 { font-size: 22px; margin: 0 0 4px; } .muted { color: #5e5a70; }
  .head { display: flex; justify-content: space-between; margin-bottom: 32px; }
  .parties { display: flex; gap: 48px; margin-bottom: 28px; } .parties h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #5e5a70; margin: 0 0 4px; }
  table { width: 100%; border-collapse: collapse; } th, td { padding: 8px 6px; border-bottom: 1px solid #e3e0ee; text-align: left; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #5e5a70; } .n { text-align: right; font-variant-numeric: tabular-nums; }
  .totals { margin-left: auto; width: 320px; margin-top: 16px; } .totals td { border: 0; padding: 4px 6px; } .total td { font-weight: 700; font-size: 15px; border-top: 2px solid #17151f; }
  footer { margin-top: 40px; font-size: 11px; color: #5e5a70; }
</style></head><body>
<div class="head">
  <div><h1>Facture ${esc(inv.invoice_number)}</h1><div class="muted">Émise le ${new Date(inv.issued_at).toLocaleDateString('fr-FR')}</div></div>
  <div style="text-align:right"><strong>World Pub</strong><div class="muted">Plateforme de collaboration</div></div>
</div>
<div class="parties">
  <div><h2>Prestataire</h2><strong>${esc(seller.display_name)}</strong><div class="muted">${esc(seller.location)}</div></div>
  <div><h2>Client</h2><strong>${esc(buyer.display_name)}</strong><div class="muted">${esc(buyer.location)}</div></div>
</div>
<table><thead><tr><th>Prestation</th><th class="n">Qté</th><th class="n">Prix unitaire</th><th class="n">Montant</th></tr></thead><tbody>${rows}</tbody></table>
<table class="totals">
  <tr><td>Montant de la prestation</td><td class="n">${euros(inv.subtotal)}</td></tr>
  <tr><td>Frais de service World Pub (${rate} %)</td><td class="n">−${euros(inv.commission_amount)}</td></tr>
  <tr class="total"><td>Net versé au prestataire</td><td class="n">${euros(inv.total)}</td></tr>
</table>
${inv.buyer_fee_amount > 0 ? `<table class="totals">
  <tr><td>Frais de service client World Pub</td><td class="n">${euros(inv.buyer_fee_amount)}</td></tr>
  <tr class="total"><td>Total payé par le client</td><td class="n">${euros(inv.subtotal + inv.buyer_fee_amount)}</td></tr>
</table>` : ''}
<footer>Montants en euros. Les frais de service prestataire sont retenus sur le paiement versé au prestataire ; les frais de service client s'ajoutent au prix de la prestation.</footer>
</body></html>`;
}

export async function printInvoice(inv: Invoice, buyer: Party, seller: Party): Promise<void> {
  await Print.printAsync({ html: invoiceHtml(inv, buyer, seller) });
}
