import * as d3 from 'd3';

export interface CategorySlice {
  key: 'grains' | 'epices';
  label: string;
  ca: number;
  kg: number;
  count: number;
}

export interface CategoryPieOptions {
  formatAr?: (value: number) => string;
  formatKg?: (value: number) => string;
}

const CATEGORY_COLORS: Record<'grains' | 'epices', string> = {
  grains: '#5b5ce6',
  epices: '#d97706',
};

const defaultAr = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} Ar`;

const defaultKg = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} kg`;

/**
 * Renders an interactive D3 donut/circular chart comparing Grains vs Épices sales.
 */
export function renderCategoryPieChart(
  container: HTMLElement | null,
  rawData: CategorySlice[],
  options: CategoryPieOptions = {},
): void {
  if (!container) return;

  const formatAr = options.formatAr ?? defaultAr;
  const formatKg = options.formatKg ?? defaultKg;

  const nonZero = rawData.filter((d) => d.ca > 0);
  const totalCa = d3.sum(rawData, (d) => d.ca);
  const totalKg = d3.sum(rawData, (d) => d.kg);

  d3.select(container).selectAll('*').remove();

  if (!nonZero.length || totalCa <= 0) {
    d3.select(container)
      .append('div')
      .attr('class', 'ana-pie-empty mut')
      .text('Aucune vente datée pour répartir le chiffre d’affaires entre Grains et Épices.');
    return;
  }

  const root = d3
    .select(container)
    .append('div')
    .attr('class', 'ana-pie-wrap');

  const stage = root
    .append('div')
    .attr('class', 'ana-pie-stage');

  const size = 264;
  const outerRadius = 112;
  const innerRadius = 66;

  const svg = stage
    .append('svg')
    .attr('class', 'ana-pie-svg')
    .attr('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`)
    .attr('role', 'img')
    .attr('aria-label', 'Répartition des ventes par catégorie de produits : Grains et Épices');

  const pie = d3
    .pie<CategorySlice>()
    .value((d) => d.ca)
    .sort(null)
    .padAngle(nonZero.length > 1 ? 0.03 : 0);

  const arc = d3
    .arc<d3.PieArcDatum<CategorySlice>>()
    .innerRadius(innerRadius)
    .outerRadius(outerRadius)
    .cornerRadius(nonZero.length > 1 ? 6 : 0);

  const hoverArc = d3
    .arc<d3.PieArcDatum<CategorySlice>>()
    .innerRadius(innerRadius)
    .outerRadius(outerRadius + 7)
    .cornerRadius(nonZero.length > 1 ? 6 : 0);

  const labelArc = d3
    .arc<d3.PieArcDatum<CategorySlice>>()
    .innerRadius((innerRadius + outerRadius) / 2)
    .outerRadius((innerRadius + outerRadius) / 2);

  const arcs = pie(nonZero);

  const centerGroup = svg.append('g').attr('class', 'ana-pie-center');
  const centerTitle = centerGroup
    .append('text')
    .attr('class', 'ana-pie-ck')
    .attr('text-anchor', 'middle')
    .attr('dy', '-0.55em')
    .text('CA total');

  const centerValue = centerGroup
    .append('text')
    .attr('class', 'ana-pie-cv')
    .attr('text-anchor', 'middle')
    .attr('dy', '0.75em')
    .text(formatAr(totalCa));

  const centerSub = centerGroup
    .append('text')
    .attr('class', 'ana-pie-cs')
    .attr('text-anchor', 'middle')
    .attr('dy', '2.1em')
    .text(formatKg(totalKg));

  const paths = svg
    .selectAll<SVGPathElement, d3.PieArcDatum<CategorySlice>>('path.ana-pie-slice')
    .data(arcs)
    .enter()
    .append('path')
    .attr('class', 'ana-pie-slice')
    .attr('fill', (d) => CATEGORY_COLORS[d.data.key])
    .attr('stroke', 'var(--sf, #ffffff)')
    .attr('stroke-width', 2)
    .attr('d', arc)
    .attr('tabindex', 0)
    .attr('aria-label', (d) => {
      const pct = Math.round((d.data.ca / totalCa) * 100);
      return `${d.data.label} : ${formatAr(d.data.ca)} (${pct} %)`;
    });

  svg
    .selectAll<SVGTextElement, d3.PieArcDatum<CategorySlice>>('text.ana-pie-pct')
    .data(arcs)
    .enter()
    .append('text')
    .attr('class', 'ana-pie-pct')
    .attr('transform', (d) => `translate(${labelArc.centroid(d)})`)
    .attr('text-anchor', 'middle')
    .attr('dy', '0.35em')
    .text((d) => {
      const share = (d.data.ca / totalCa) * 100;
      return share >= 8 ? `${Math.round(share)} %` : '';
    });

  const legend = root.append('div').attr('class', 'ana-pie-legend');

  const rows = legend
    .selectAll<HTMLDivElement, CategorySlice>('div.ana-pie-row')
    .data(rawData)
    .enter()
    .append('div')
    .attr('class', 'ana-pie-row')
    .attr('tabindex', 0);

  rows.each(function (d) {
    const row = d3.select(this);
    const share = (d.ca / totalCa) * 100;

    const head = row.append('div').attr('class', 'ana-pie-rhd');
    const left = head.append('span').attr('class', 'ana-pie-rnm');
    left
      .append('i')
      .attr('class', 'ana-pie-dot')
      .style('background', CATEGORY_COLORS[d.key]);
    left.append('strong').text(d.label);

    head
      .append('span')
      .attr('class', 'ana-pie-rsh saas-mono')
      .text(`${share.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`);

    const metrics = row.append('div').attr('class', 'ana-pie-rmet');
    metrics
      .append('b')
      .attr('class', 'saas-mono')
      .text(formatAr(d.ca));
    metrics
      .append('span')
      .attr('class', 'mut')
      .text(`${formatKg(d.kg)} · ${d.count} livraison(s)`);
  });

  const highlight = (activeKey: string | null): void => {
    paths
      .transition()
      .duration(160)
      .attr('d', (d) => (d.data.key === activeKey ? hoverArc(d) : arc(d)) || '')
      .style('opacity', (d) => (!activeKey || d.data.key === activeKey ? '1' : '0.45'));

    rows.classed('is-active', (d) => d.key === activeKey);

    if (activeKey) {
      const hit = rawData.find((d) => d.key === activeKey);
      if (hit) {
        const pct = ((hit.ca / totalCa) * 100).toLocaleString('fr-FR', {
          maximumFractionDigits: 1,
        });
        centerTitle.text(`${hit.label} · ${pct} %`);
        centerValue.text(formatAr(hit.ca));
        centerSub.text(formatKg(hit.kg));
        return;
      }
    }
    centerTitle.text('CA total');
    centerValue.text(formatAr(totalCa));
    centerSub.text(formatKg(totalKg));
  };

  paths
    .on('mouseenter focus', (_event, d) => highlight(d.data.key))
    .on('mouseleave blur', () => highlight(null));

  rows
    .on('mouseenter focus', (_event, d) => highlight(d.key))
    .on('mouseleave blur', () => highlight(null));
}
