import PrintSheet from './PrintSheet.jsx';

// Same look as the business report; used by Purchases and Sales History
export default function ReportSheet({ title, period, summary, head, rows, onDone }) {
  const table = (h, body) => <table><thead><tr>{h.map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>;
  return (
    <PrintSheet name={`Fordpharmacy-${title.split(' ')[0]}-${period}`} page="size: A4; margin: 0" onDone={onDone}>
      <div className="report">
        <div className="report-head"><h1>FORD PHARMACY</h1><h2>{title}</h2><p>Period: {period} | Generated: {new Date().toLocaleString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' })}</p></div>
        <h3>Summary</h3>{table(['Metric', 'Value'], summary)}
        <h3>Records</h3>{table(head, rows)}
      </div>
    </PrintSheet>
  );
}