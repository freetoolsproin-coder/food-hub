import React, { useState } from 'react';
import { Notice, RangePicker, Stars, day, hourLabel, link, money, plural, today, useLoad } from '../ui.jsx';
import { Bars, Columns } from './Sales.jsx';
import { Review } from './Ratings.jsx';

export const compare = (now, before, single) => { if (!before) return 'No earlier sales to compare'; const diff = Math.round(((now - before) / before) * 100); return diff === 0 ? 'Same as before' : `${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'} than the ${single ? 'day' : 'period'} before`; };
export function SalesChart({ from, to, hours, days }) {
  if (from !== to) return <Columns label="Sales by day" rows={days.map((x) => ({ ...x, name: day(x.date) }))} />;
  const used = hours.filter((h) => h.bills);
  return used.length ? <Columns label="Sales by hour" rows={hours.slice(used[0].hour, used.at(-1).hour + 1).map((h) => ({ ...h, name: hourLabel(h.hour) }))} /> : <p className="tip">No sales in these dates.</p>;
}

export default function Dashboard({ call, hotel, base }) {
  const [range, setRange] = useState({ from: today(), to: today() });
  const query = `from=${range.from}&to=${range.to}`;
  const d = useLoad(async () => { const [sales, ratings, wallet] = await Promise.all([call(`/report?${query}`), call(`/ratings?${query}`), call(`/wallet?${query}`)]); return { sales, ratings, wallet, range }; }, [call, query], 60000);
  const x = d.data; const single = range.from === range.to;
  return <><header className="page-head"><h1>Dashboard</h1></header><div className="filters"><RangePicker range={range} onChange={setRange} /></div><Notice>{d.error}</Notice>
    {!x ? !d.error && <div className="skeleton" aria-label="Loading"><i /><i /></div> : <>
      <dl className="figures"><div className="main"><dt>Sales</dt><dd>{money(x.sales.totals.sales)}</dd><small>{compare(x.sales.totals.sales, x.sales.previous.sales, single)}</small></div><div><dt>Bills</dt><dd>{x.sales.totals.bills}</dd><small>{money(x.sales.totals.average)} on average</small></div><div><dt>Customer rating</dt><dd>{hotel.rating ? `${hotel.rating} of 5` : 'None yet'}</dd><small>{plural(hotel.ratingCount || 0, 'rating')} in all</small></div><div><dt>Wallet money added</dt><dd>{money(x.wallet.totals.topup)}</dd><small>{money(x.wallet.totals.payment)} spent from wallets</small></div><div><dt>Cancelled</dt><dd>{x.sales.totals.cancelled}</dd><small>{money(x.sales.totals.cancelledAmount)}</small></div></dl>
      <div className="grid2"><section className="panel2"><h2>{single ? 'Sales by hour' : 'Sales by day'}</h2><SalesChart from={x.range.from} to={x.range.to} hours={x.sales.hours} days={x.sales.days} /></section><section className="panel2"><h2>Top items</h2>{x.sales.items.length ? <Bars label="Top items" rows={x.sales.items.slice(0, 8).map((i) => ({ name: i.name, value: i.qty, text: String(i.qty) }))} /> : <p className="tip">No sales in these dates.</p>}</section></div>
      <section className="panel2"><div className="panel-head"><h2>Latest ratings</h2><a href={link(`${base}/ratings`)}>See all ratings</a></div>{x.ratings.count ? <><p><Stars value={x.ratings.average} /> <b>{x.ratings.average}</b> from {plural(x.ratings.count, 'rating')} in these dates</p>{x.ratings.reviews.slice(0, 4).map((r) => <Review key={r.id} r={r} />)}</> : <p className="tip">No ratings in these dates.</p>}</section></>}</>;
}
