import * as d3 from 'd3';

export interface MarginMonthPoint {
  month: string; // YYYY-MM
  label: string; // short e.g. "oct. 26"
  fullLabel: string; // e.g. "octobre 2026"
  margin: number;
  ca: number;
  cg: number;
  kg: number;
  rate: number;
  count: number;
}

export interface MarginSeries {
  id: string;
  name: string;
  color?: string;
  points: MarginMonthPoint[];
}

export interface MarginLineOptions {
  formatAr?: (value: number) => string;
  formatKg?: (value: number) => string;
  formatCompactAr?: (value: number) => string;
  emptyText?: string;
}

const SERIES_PALETTE = [
  '#5b5ce6',
  '#1fa971',
  '#d97706',
  '#0891b2',
  '#8b5cf6',
  '#e11d48',
];

const defaultAr = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} Ar`;

const defaultKg = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} kg`;

const defaultCompactAr = (v: number): string => {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e6) {
    return `${sign}${(abs / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  }
  if (abs >= 1e3) {
    return `${sign}${Math.round(abs / 1e3)} k`;
  }
  return `${sign}${Math.round(abs)}`;
};

const formatPct = (r: number): string =>
  `${(r * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;

/**
 * Renders an interactive D3 line chart of monthly gross margin evolution by product.
 */
export function renderMarginLineChart(
  container: HTMLElement | null,
  seriesList: MarginSeries[],
  options: MarginLineOptions = {},
): void {
  if (!container) return;

  const formatAr = options.formatAr ?? defaultAr;
  const formatKg = options.formatKg ?? defaultKg;
  const formatCompactAr = options.formatCompactAr ?? defaultCompactAr;

  d3.select(container).selectAll('*').remove();

  const validSeries = seriesList.filter((s) => s.points.length > 0);
  const hasAnyActivity = validSeries.some((s) =>
    s.points.some((p) => p.count > 0 || p.ca !== 0 || p.margin !== 0),
  );

  if (!validSeries.length || !hasAnyActivity) {
    d3.select(container)
      .append('div')
      .attr('class', 'ana-line-empty mut')
      .text(
        options.emptyText ??
          'Aucune livraison enregistrée pour calculer l’évolution mensuelle de la marge brute de ce produit.',
      );
    return;
  }

  const isMulti = validSeries.length > 1;
  const months = validSeries[0].points.map((p) => ({
    month: p.month,
    label: p.label,
    fullLabel: p.fullLabel,
  }));

  const coloredSeries = validSeries.map((s, idx) => ({
    ...s,
    color: s.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length],
  }));

  const root = d3
    .select(container)
    .append('div')
    .attr('class', 'ana-line-wrap');

  // Summary strip for single series (or aggregated across compared products)
  const allPoints = coloredSeries.flatMap((s) => s.points);
  const byMonthAgg = months.map((m, i) => {
    let margin = 0;
    let ca = 0;
    let count = 0;
    coloredSeries.forEach((s) => {
      const pt = s.points[i];
      if (pt) {
        margin += pt.margin;
        ca += pt.ca;
        count += pt.count;
      }
    });
    return { ...m, margin, ca, count };
  });

  const totalMargin = d3.sum(allPoints, (p) => p.margin);
  const totalCa = d3.sum(allPoints, (p) => p.ca);
  const totalCount = d3.sum(allPoints, (p) => p.count);
  const activeMonths = byMonthAgg.filter((m) => m.count > 0 || m.margin !== 0);
  const avgMonthly = activeMonths.length ? totalMargin / activeMonths.length : 0;
  const avgRate = totalCa > 0 ? totalMargin / totalCa : 0;
  const bestMonth = activeMonths.length
    ? activeMonths.reduce((best, cur) => (cur.margin > best.margin ? cur : best), activeMonths[0])
    : null;

  const kpiStrip = root.append('div').attr('class', 'ana-line-kpis');
  const kpiItems: Array<{ label: string; value: string; tone?: string; sub?: string }> = [
    {
      label: isMulti ? 'Marge brute cumulée' : 'Marge brute totale',
      value: formatAr(totalMargin),
      tone: totalMargin < 0 ? 'no' : totalMargin > 0 ? 'ok' : '',
      sub: `${totalCount} livraison(s)`,
    },
    {
      label: 'Moyenne / mois actif',
      value: formatAr(avgMonthly),
      tone: avgMonthly < 0 ? 'no' : '',
      sub: `${activeMonths.length} mois actif(s)`,
    },
    {
      label: 'Meilleur mois',
      value: bestMonth ? formatAr(bestMonth.margin) : '—',
      tone: bestMonth && bestMonth.margin > 0 ? 'ok' : '',
      sub: bestMonth ? bestMonth.fullLabel : 'Aucune vente',
    },
    {
      label: 'Taux de marge moyen',
      value: totalCa > 0 ? formatPct(avgRate) : '—',
      tone: avgRate < 0 ? 'no' : avgRate >= 0.15 ? 'ok' : '',
      sub: totalCa > 0 ? `CA : ${formatAr(totalCa)}` : '',
    },
  ];

  kpiStrip
    .selectAll('div.ana-line-kpi')
    .data(kpiItems)
    .enter()
    .append('div')
    .attr('class', (d) => `ana-line-kpi${d.tone ? ` is-${d.tone}` : ''}`)
    .each(function (d) {
      const el = d3.select(this);
      el.append('span').attr('class', 'ana-line-kl').text(d.label);
      el.append('b').attr('class', 'ana-line-kv saas-mono').text(d.value);
      if (d.sub) el.append('small').attr('class', 'ana-line-ks').text(d.sub);
    });

  // Chart Stage + floating tooltip
  const stage = root.append('div').attr('class', 'ana-line-stage');

  const hostW = Math.round(container.getBoundingClientRect().width || 0);
  const W = hostW >= 240 ? Math.min(860, hostW) : 760;
  const isCompact = W < 500;
  const H = isCompact ? 236 : 276;
  const margin = {
    top: 18,
    right: isCompact ? 14 : 22,
    bottom: 34,
    left: isCompact ? 50 : 64,
  };
  const innerW = W - margin.left - margin.right;
  const innerH = H - margin.top - margin.bottom;

  const svg = stage
    .append('svg')
    .attr('class', 'ana-line-svg')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img')
    .attr(
      'aria-label',
      `Évolution mensuelle de la marge brute : ${coloredSeries.map((s) => s.name).join(', ')}`,
    );

  const tooltip = stage
    .append('div')
    .attr('class', 'ana-line-tip')
    .attr('hidden', true);

  const g = svg
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const xScale = d3
    .scalePoint<string>()
    .domain(months.map((m) => m.month))
    .range([months.length === 1 ? innerW / 2 : 12, months.length === 1 ? innerW / 2 : innerW - 12])
    .padding(0);

  const allValues = allPoints.map((p) => p.margin);
  let yMin = Math.min(0, ...allValues);
  let yMax = Math.max(0, ...allValues);
  if (yMin === yMax) {
    yMax = yMin + 1000;
  } else {
    const pad = (yMax - yMin) * 0.14;
    if (yMax > 0) yMax += pad;
    if (yMin < 0) yMin -= pad;
  }

  const yScale = d3.scaleLinear().domain([yMin, yMax]).nice(5).range([innerH, 0]);
  const yZero = yScale(0);

  // Horizontal Gridlines & Y labels
  const yTicks = yScale.ticks(5);
  const yGrid = g.append('g').attr('class', 'ana-line-grid');
  yGrid
    .selectAll('line')
    .data(yTicks)
    .enter()
    .append('line')
    .attr('x1', 0)
    .attr('x2', innerW)
    .attr('y1', (d) => yScale(d))
    .attr('y2', (d) => yScale(d))
    .attr('class', (d) => (d === 0 ? 'ana-line-zero' : 'ana-line-gl'));

  yGrid
    .selectAll('text')
    .data(yTicks)
    .enter()
    .append('text')
    .attr('x', -10)
    .attr('y', (d) => yScale(d))
    .attr('dy', '0.34em')
    .attr('text-anchor', 'end')
    .attr('class', 'ana-line-ytick saas-mono')
    .text((d) => formatCompactAr(d));

  // Emphasized zero baseline when negative values exist
  if (yMin < 0 && yMax > 0) {
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', yZero)
      .attr('y2', yZero)
      .attr('class', 'ana-line-zero-emph');
  }

  // X Axis Month Labels
  const step = Math.max(1, Math.ceil(months.length / 9));
  g.append('g')
    .attr('class', 'ana-line-xax')
    .selectAll('text')
    .data(months)
    .enter()
    .append('text')
    .attr('x', (d) => xScale(d.month) ?? 0)
    .attr('y', innerH + 22)
    .attr('text-anchor', 'middle')
    .attr('class', 'ana-line-xtick')
    .text((d, i) => (i % step === 0 || i === months.length - 1 ? d.label : ''));

  const defs = svg.append('defs');

  // Area & Line Generators
  const lineGen = d3
    .line<MarginMonthPoint>()
    .x((d) => xScale(d.month) ?? 0)
    .y((d) => yScale(d.margin))
    .curve(d3.curveMonotoneX);

  const areaGen = d3
    .area<MarginMonthPoint>()
    .x((d) => xScale(d.month) ?? 0)
    .y0(yZero)
    .y1((d) => yScale(d.margin))
    .curve(d3.curveMonotoneX);

  coloredSeries.forEach((s, idx) => {
    const sg = g.append('g').attr('class', 'ana-line-series');

    if (!isMulti && s.points.length >= 2) {
      const gradId = `ana-mg-grad-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      const grad = defs
        .append('linearGradient')
        .attr('id', gradId)
        .attr('x1', '0')
        .attr('y1', '0')
        .attr('x2', '0')
        .attr('y2', '1');
      grad
        .append('stop')
        .attr('offset', '0%')
        .attr('stop-color', s.color)
        .attr('stop-opacity', 0.22);
      grad
        .append('stop')
        .attr('offset', '100%')
        .attr('stop-color', s.color)
        .attr('stop-opacity', 0.01);

      sg.append('path')
        .datum(s.points)
        .attr('class', 'ana-line-area')
        .attr('fill', `url(#${gradId})`)
        .attr('d', areaGen);
    }

    if (s.points.length >= 2) {
      sg.append('path')
        .datum(s.points)
        .attr('class', 'ana-line-path')
        .attr('fill', 'none')
        .attr('stroke', s.color)
        .attr('stroke-width', isMulti ? 2.2 : 2.7)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round')
        .attr('d', lineGen);
    }

    // Data point dots
    sg.selectAll('circle.ana-line-pt')
      .data(s.points)
      .enter()
      .append('circle')
      .attr('class', (d) =>
        `ana-line-pt${d.margin < 0 ? ' is-neg' : ''}${d.count === 0 ? ' is-empty-pt' : ''}`,
      )
      .attr('cx', (d) => xScale(d.month) ?? 0)
      .attr('cy', (d) => yScale(d.margin))
      .attr('r', (d) => (d.count > 0 ? (isMulti ? 3.5 : 4.2) : 2.5))
      .attr('fill', (d) => (d.margin < 0 ? 'var(--no, #e5484d)' : s.color))
      .attr('stroke', 'var(--sf, #ffffff)')
      .attr('stroke-width', 2)
      .style('opacity', (d) => (d.count > 0 || !isMulti ? 1 : 0.45));
  });

  // Hover crosshair guide & active halos
  const guideLine = g
    .append('line')
    .attr('class', 'ana-line-guide')
    .attr('y1', 0)
    .attr('y2', innerH)
    .style('opacity', 0);

  const activeHalos = g
    .selectAll<SVGCircleElement, (typeof coloredSeries)[0]>('circle.ana-line-halo')
    .data(coloredSeries)
    .enter()
    .append('circle')
    .attr('class', 'ana-line-halo')
    .attr('r', 6.5)
    .attr('fill', (s) => s.color)
    .attr('stroke', 'var(--sf, #ffffff)')
    .attr('stroke-width', 2.5)
    .style('opacity', 0)
    .style('pointer-events', 'none');

  const hideHover = (): void => {
    guideLine.style('opacity', 0);
    activeHalos.style('opacity', 0);
    tooltip.attr('hidden', true);
  };

  const showHoverAt = (idx: number): void => {
    const m = months[idx];
    if (!m) return;
    const cx = xScale(m.month) ?? 0;

    guideLine.attr('x1', cx).attr('x2', cx).style('opacity', 1);

    activeHalos
      .attr('cx', cx)
      .attr('cy', (s) => yScale(s.points[idx]?.margin ?? 0))
      .attr('fill', (s) =>
        (s.points[idx]?.margin ?? 0) < 0 ? 'var(--no, #e5484d)' : s.color,
      )
      .style('opacity', 1);

    // Build tooltip HTML safely using D3 text nodes
    tooltip.selectAll('*').remove();
    tooltip.append('div').attr('class', 'ana-line-tip-hd').text(m.fullLabel);

    if (isMulti) {
      const list = tooltip.append('div').attr('class', 'ana-line-tip-list');
      const rows = coloredSeries
        .map((s) => ({ s, pt: s.points[idx] }))
        .filter((x) => x.pt)
        .sort((a, b) => b.pt.margin - a.pt.margin);

      rows.forEach(({ s, pt }) => {
        const r = list.append('div').attr('class', 'ana-line-tip-row');
        const left = r.append('span').attr('class', 'ana-line-tip-nm');
        left.append('i').style('background', s.color);
        left.append('span').text(s.name);
        r.append('b')
          .attr('class', `saas-mono ${pt.margin < 0 ? 'no' : pt.margin > 0 ? 'ok' : ''}`)
          .text(formatAr(pt.margin));
      });
    } else {
      const pt = coloredSeries[0].points[idx];
      if (pt) {
        const list = tooltip.append('div').attr('class', 'ana-line-tip-list');
        const addRow = (k: string, v: string, cls = '') => {
          const r = list.append('div').attr('class', 'ana-line-tip-row');
          r.append('span').text(k);
          r.append('b').attr('class', `saas-mono${cls ? ` ${cls}` : ''}`).text(v);
        };
        addRow('Marge brute', formatAr(pt.margin), pt.margin < 0 ? 'no' : pt.margin > 0 ? 'ok' : '');
        addRow('Chiffre d’affaires', formatAr(pt.ca));
        addRow('Coût de revient', formatAr(pt.cg));
        addRow('Taux de marge', pt.ca > 0 ? formatPct(pt.rate) : '—');
        addRow('Volume', `${formatKg(pt.kg)} · ${pt.count} livr.`);
      }
    }

    tooltip.attr('hidden', null);

    // Position tooltip cleanly inside stage
    const stageNode = stage.node() as HTMLElement | null;
    const tipNode = tooltip.node() as HTMLElement | null;
    if (stageNode && tipNode) {
      const stageRect = stageNode.getBoundingClientRect();
      const relX = ((margin.left + cx) / W) * stageRect.width;
      const tipW = tipNode.offsetWidth || 210;
      const left =
        relX + 16 + tipW > stageRect.width
          ? Math.max(6, relX - tipW - 14)
          : Math.max(6, relX + 14);
      tooltip.style('left', `${Math.round(left)}px`).style('top', '10px');
    }
  };

  // Interactive transparent pointer overlay
  const xPositions = months.map((m) => xScale(m.month) ?? 0);
  g.append('rect')
    .attr('class', 'ana-line-overlay')
    .attr('x', 0)
    .attr('y', 0)
    .attr('width', innerW)
    .attr('height', innerH)
    .attr('fill', 'transparent')
    .on('pointermove pointerdown', function (event: PointerEvent) {
      const [mx] = d3.pointer(event, this);
      let bestIdx = 0;
      let bestDist = Infinity;
      xPositions.forEach((xp, i) => {
        const dist = Math.abs(xp - mx);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      });
      showHoverAt(bestIdx);
    })
    .on('pointerleave', hideHover);

  // Legend when multiple products are compared
  if (isMulti) {
    const leg = root.append('div').attr('class', 'ana-line-legend');
    coloredSeries.forEach((s) => {
      const tot = d3.sum(s.points, (p) => p.margin);
      const item = leg.append('span').attr('class', 'ana-line-leg-it');
      item.append('i').style('background', s.color);
      item.append('span').text(s.name);
      item
        .append('b')
        .attr('class', `saas-mono ${tot < 0 ? 'no' : ''}`)
        .text(formatAr(tot));
    });
  }
}
