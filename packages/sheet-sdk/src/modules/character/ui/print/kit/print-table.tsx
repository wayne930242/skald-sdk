import type { CSSProperties, Key, ReactNode } from "react";
import { pt } from "./geometry";
import "./print-kit.css";

interface PrintTableProps<K extends string> {
  columns: readonly { key: K; label: ReactNode; weight: number; className?: string }[];
  rows: readonly { key: Key; cells: Readonly<Record<K, ReactNode>>; cellClasses?: Partial<Record<K, string>> }[];
  blankRows: number;
  rowHeight: number;
  /** Use null when the caller's stylesheet supplies all table styles. */
  className?: string | null;
  rowHeightProperty?: `--${string}`;
}

export function PrintTable<K extends string>({ columns, rows, blankRows, rowHeight, className = "pk-table", rowHeightProperty = "--pk-table-row" }: PrintTableProps<K>) {
  const total = columns.reduce((sum, column) => sum + column.weight, 0);
  return (
    <table className={className ?? undefined} style={{ [rowHeightProperty]: pt(rowHeight) } as CSSProperties}>
      <colgroup>{columns.map(({ key, weight }) => <col key={key} style={{ width: `${(weight / total) * 100}%` }} />)}</colgroup>
      <thead><tr>{columns.map(({ key, label }) => <th key={key}>{label}</th>)}</tr></thead>
      <tbody>
        {rows.map(row => <tr key={row.key}>{columns.map(({ key, className }) => (
          <td key={key} className={row.cellClasses?.[key] ?? className}>{row.cells[key]}</td>
        ))}</tr>)}
        {Array.from({ length: blankRows }, (_, i) => <tr key={`blank-${i}`}>{columns.map(({ key }) => <td key={key} />)}</tr>)}
      </tbody>
    </table>
  );
}
