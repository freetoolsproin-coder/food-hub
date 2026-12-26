import React, { useState } from 'react';
import { Empty, Notice, RangePicker, Stars, addDays, dayTime, money, plural, today, useLoad } from '../ui.jsx';
import { Bars } from './Sales.jsx';

export function Review({ r, hotel }) {
  return <article className="review"><header><Stars value={r.stars} /><b>{r.customer}</b><small>{dayTime(r.at)}, token {r.token}, {money(r.total)}{hotel ? `, ${r.hotelName}` : ''}</small></header>{r.comment && <p>{r.comment}</p>}{r.items.length > 0 && <ul>{r.items.map((i) => <li key={i.id} className={i.stars <= 2 ? 'low' : ''}>{i.name}: {i.stars} of 5</li>)}</ul>}{r.stars <= 2 && r.mobile && <a href={`tel:${r.mobile}`}>Call {r.mobile}</a>}</article>;
}
// Used by the hotel and, for all hotels, by the super admin.
export function RatingsView({ d, manyHotels }) {
  const [low, setLow] = useState(false);
  if (!d.count) return <Empty title="No ratings in these dates">Customers can rate the hotel and each dish after an online order is delivered or collected.</Empty>;
  const reviews = low ? d.reviews.filter((r) => r.stars <= 2 || r.items.some((i) => i.stars <= 2)) : d.reviews;
  return <>
    <div className="grid2"><section className="panel2"><h2>Hotel rating</h2><div className="score"><div><p className="big">{d.average}</p><Stars value={d.average} /><p className="tip">{plural(d.count, 'rating')} from {plural(d.finished, 'finished order')}</p></div><Bars label="Ratings by stars" rows={d.stars.map((s) => ({ name: `${s.stars} stars`, value: s.count, text: String(s.count) }))} /></div></section>
      <section className="panel2"><h2>Dishes, lowest first</h2>{d.dishes.length ? <table className="table"><tbody>{d.dishes.slice(0, 10).map((x) => <tr key={x.id}><td>{x.name}</td><td><Stars value={x.average} size={15} /></td><td className={`n${x.average < 3 ? ' short' : ''}`}>{x.average}<small>{plural(x.count, 'rating')}</small></td></tr>)}</tbody></table> : <p className="tip">No dish has been rated yet.</p>}</section></div>
    <section className="panel2"><div className="panel-head"><h2>What customers say</h2><div className="seg" role="group" aria-label="Show"><button aria-pressed={!low} onClick={() => setLow(false)}>All</button><button aria-pressed={low} onClick={() => setLow(true)}>Needs attention</button></div></div>{reviews.length ? reviews.map((r) => <Review key={r.id} r={r} hotel={manyHotels} />) : <p className="tip">Nothing rated 2 stars or less.</p>}</section></>;
}
export default function Ratings({ call }) {
  const [range, setRange] = useState({ from: addDays(today(), -6), to: today() });
  const d = useLoad(() => call(`/ratings?from=${range.from}&to=${range.to}`), [call, range], 60000);
  return <><header className="page-head"><h1>Ratings</h1>{d.data?.overall.rating && <p>{d.data.overall.rating} of 5 overall, from {plural(d.data.overall.count, 'rating')}. This is what customers see.</p>}</header><div className="filters"><RangePicker range={range} onChange={setRange} /></div><Notice>{d.error}</Notice>{d.data && <RatingsView d={d.data} />}</>;
}
