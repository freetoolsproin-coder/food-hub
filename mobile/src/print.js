import { printAsync } from 'expo-print';
import { printPaperWidth, receiptDocument } from '../shared/receipt';
import { readSaved, save } from './api';

const key = 'printer-paper-width';
export const getPaperWidth = async () => printPaperWidth(await readSaved(key));
export const setPaperWidth = (width) => save(key, printPaperWidth(width));

export async function printReceipt(title, html, width) {
  const paper = width ?? await getPaperWidth();
  await printAsync({ html: receiptDocument(title, html, paper) });
}
