import { billHtml, kitchenHtml } from '../../../shared/receipt.js';
import { printReceipt } from '../print.js';

export const printBill = (order, hotel) => printReceipt('Bill', billHtml(order, hotel));
export const printKitchen = (order) => printReceipt('Kitchen slip', kitchenHtml(order));
