// Row by row, so a pulse can travel from the assets down to the dashboard.
const EDGES = [
    [0, "M103 66V112"], [0, "M317 66V112"], [0, "M190 66L240 112"],
    [1, "M103 172C103 200 170 190 190 218"], [1, "M317 172C317 200 250 190 230 218"],
    [2, "M210 278V324"],
];

const NODES = [
    { x: 8, y: 6, name: "AWS", sub: "assets" },
    { x: 222, y: 6, name: "GitHub", sub: "assets" },
    { x: 8, y: 112, name: "Prowler", sub: "posture checks" },
    { x: 222, y: 112, name: "Cartography", sub: "asset discovery" },
    { x: 115, y: 218, name: "Neo4j", sub: "relationships", hub: true },
    { x: 115, y: 324, name: "Grafana", sub: "risk dashboards" },
];

export default function Synapse() {
    return (
        <article className="synapse">
            <div>
                <h3>Synapse risk analysis platform</h3>
                <p>
                    A self-hosted platform that discovers AWS and GitHub assets, correlates their vulnerabilities and
                    misconfigurations, and shows the risk as a graph.
                </p>
                <p>Hackathon project at Leapfrog Technology.</p>
            </div>
            <svg viewBox="0 0 420 390" role="img" aria-label="How Synapse fits together: AWS and GitHub assets are read by Prowler and Cartography, related in Neo4j and shown in Grafana">
                {EDGES.map(([row, d]) => (
                    <g key={d} style={{ "--row": row }}>
                        <path d={d} />
                        <path className="flow" d={d} pathLength="100" />
                    </g>
                ))}
                {NODES.map((n) => (
                    <g key={n.name} className={n.hub ? "node hub" : "node"} transform={`translate(${n.x} ${n.y})`} style={{ "--row": Math.floor(n.y / 106) }}>
                        <rect width="190" height="60" rx="5" />
                        <text x="95" y="27">{n.name}</text>
                        <text className="sub" x="95" y="47">{n.sub}</text>
                    </g>
                ))}
            </svg>
        </article>
    );
}
