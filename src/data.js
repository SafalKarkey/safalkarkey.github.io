export const EMAIL = "contact@safalkarki7.com.np";

export const SOCIALS = [
    { label: "GitHub", href: "https://github.com/SafalKarkey" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/safal-karki/" },
    { label: "X", href: "https://x.com/safalkarkey" },
];

export const USEFUL_LINKS = [{ label: "Resume builder", href: "/resume" }, { label: "Blog", href: "/" }, { label: "Kathmandu lake", href: "/lake" }];

export const NAV = [
    { id: "about", label: "About" },
    { id: "experience", label: "Experience" },
    { id: "skills", label: "Skills" },
    { id: "projects", label: "Projects" },
    { id: "contact", label: "Contact" },
];

export const TIMELINE = [
    {
        when: "Sep 2026 to now",
        title: "AI Security Engineer",
        where: "Waft X",
        points: [
            "Run adversarial tests against production LLM agents to find prompt injection, data exfiltration and over-disclosure risks.",
            "Build repeatable test cases with deterministic verifiers, so agent behavior can be measured across runs.",
        ],
        now: true,
    },
    {
        when: "Aug 2025 to Aug 2026",
        title: "Associate Software Engineer, Security Operations",
        where: "Leapfrog Technology",
        points: [
            "Moved SIEM detection rules into CI/CD, improving alert quality and cutting noise.",
            "Ran vulnerability assessments and penetration tests on client and internal web apps, APIs, networks, Active Directory and ESXi.",
            "Traced multi-stage attack paths through lateral movement and privilege escalation, then turned them into prioritized hardening and detection work.",
            "Audited firewalls and network infrastructure for exposure, segmentation gaps and lateral movement risk.",
            "Reviewed Active Directory privilege paths to surface excessive access and support least privilege.",
            "Wrote security reports for engineers and non-technical stakeholders, and ran internal awareness sessions.",
            "Extended testing with MCP tooling in Burp Suite and Ghidra, and researched LLM attack surfaces.",
        ],
    },
    {
        when: "Jun to Aug 2025",
        title: "DevOps and SecOps Fellow",
        where: "Leapfrog Technology",
        points: [
            "Deployed and secured containerized applications on AWS ECS and Kubernetes.",
            "Took a 3-tier application from local deployment to the cloud, step by step.",
            "Built foundations in networking, virtualization and Linux server administration.",
        ],
    },
];

export const EDUCATION = [
    {
        when: "2025",
        title: "Bachelor in Electronics, Communication and Information Engineering",
        where: "Thapathali Campus, Institute of Engineering, Tribhuvan University",
    },
    { when: "2021", title: "+2 Science, Physics stream", where: "Southwestern State College" },
    { when: "2018", title: "Secondary Education Examination (SEE)", where: "Greenland High School" },
];

export const SKILLS = [
    {
        name: "AI and LLM security",
        items: ["Prompt injection", "Jailbreak testing", "AI red teaming", "Data-exfiltration testing", "MCP tooling for Burp Suite and Ghidra"],
    },
    {
        name: "Monitoring and detection",
        items: ["SIEM detection tuning and alerting", "Detection-as-code through CI/CD", "Log analysis", "Threat modeling", "Threat hunting from an attacker's perspective"],
    },
    {
        name: "Vulnerability and risk",
        items: ["VAPT: web, API, network, Active Directory, ESXi", "Vulnerability correlation and prioritization", "Remediation reporting", "Burp Suite", "OWASP Top 10"],
    },
    {
        name: "Cloud and containers",
        items: ["AWS asset discovery and posture checks", "Prowler and Cartography", "ECS and Kubernetes deployments", "Container security", "Cloudflare Tunnel"],
    },
    {
        name: "Network and infrastructure",
        items: ["Firewall and network auditing", "Lateral movement risk analysis", "Linux hardening", "DNS and secure architecture"],
    },
    {
        name: "Identity and access",
        items: ["Active Directory attack paths", "Privilege escalation", "Least-privilege review", "Privileged access abuse paths"],
    },
    {
        name: "DevSecOps and automation",
        items: ["CI/CD and GitOps", "Git", "Docker", "Bash and command-line tooling", "API integration"],
    },
    {
        name: "Reporting and awareness",
        items: ["Pentest reports for technical readers", "Pentest reports for everyone else", "Security awareness sessions"],
    },
];

export const PROJECTS = [
    {
        name: "Virtual hand",
        text: "A glove fitted with sensors drives a hand in Unity, with a microcontroller streaming live input through Node.js.",
        img: "hand", w: 959, h: 510,
        alt: "Four views of a simulated hand moving in a desert scene",
        links: [["Code", "https://github.com/SafalKarkey/VHand"]],
    },
    {
        name: "Humanoid robot",
        text: "Final-year team project. A vision-driven humanoid with dynamic control, simulated with Lua, then built in hardware on Node.js, ESP32 and ESP32-CAM.",
        img: "robot", w: 697, h: 630,
        alt: "White humanoid robot model standing in a simulator",
        links: [["Watch the demo", "https://www.youtube.com/watch?v=2A26gmyEhpI"]],
    },
    {
        name: "Flappy-NP",
        text: "A browser game that flies a small bird past Dharahara towers, with the Himalaya behind.",
        img: "flappy", w: 1181, h: 872,
        alt: "Flappy-NP gameplay: a bird flying between white towers in front of snowy mountains",
        links: [["Play it", "https://safalkarkey.github.io/flappy-np/"], ["Code", "https://github.com/SafalKarkey/flappy-np"]],
    },
    {
        name: "Nepal census 2021",
        text: "The national census as maps you can browse by category and province.",
        img: "census", w: 1117, h: 925,
        alt: "Province map of Nepal coloured by census figures",
        links: [["Explore the maps", "https://safalkarkey.github.io/Census-Visualization/"]],
    },
];

export const QUOTES = [
    ["He who has a why to live can bear almost any how.", "Nietzsche"],
    ["The happiness of your life depends upon the quality of your thoughts.", "Marcus Aurelius"],
    ["What does not kill me, makes me stronger.", "Nietzsche"],
    ["Waste no more time arguing about what a good man should be. Be one.", "Marcus Aurelius"],
    ["Freedom is the freedom to say that two plus two make four.", "Orwell"],
];
