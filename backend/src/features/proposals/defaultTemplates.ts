/**
 * Default proposal templates seeded during workspace bootstrap.
 * Each template matches Omit<ProposalTemplateRecord, 'templateId' | 'workspaceId' | 'usageCount' | 'createdAt' | 'updatedAt'>.
 */
import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { proposalTemplateRepository } from './proposalTemplate.repository';
import type { ProposalTemplateRecord, ProposalSectionType } from './proposal.types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TemplateContent = Omit<ProposalTemplateRecord, 'templateId' | 'workspaceId' | 'usageCount' | 'createdAt' | 'updatedAt'>;

interface SectionDraft {
  type: ProposalSectionType;
  title: string;
  content: string;
  order: number;
}

const DEFAULT_PRICING = {
  mode: 'itemized' as const,
  lineItems: [
    { description: 'Service', quantity: 1, unitPriceCents: 100000, totalCents: 100000 },
  ],
  totalCents: 100000,
};

// ---------------------------------------------------------------------------
// 1. Professional Services Proposal
// ---------------------------------------------------------------------------

const professionalServicesSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'Thank you for considering **[Your Name / Company]** for this engagement. This proposal outlines our approach to delivering comprehensive professional services tailored to **[Client Company]**\'s unique needs. We are confident that our methodology and expertise will drive meaningful results for your organization.',
    order: 0,
  },
  {
    type: 'about_you',
    title: 'About Us',
    content:
      '**About [Your Name / Company]**\n\nWith years of experience delivering high-impact consulting services, we bring a proven track record of success across diverse industries. Our team combines deep domain expertise with a practical, results-oriented approach.\n\nKey differentiators:\n- **Industry experience** across technology, healthcare, finance, and professional services\n- **Certified practitioners** with advanced degrees and recognized credentials\n- **Client-first philosophy** ensuring your goals remain the priority throughout our engagement',
    order: 1,
  },
  {
    type: 'understanding',
    title: 'Understanding of Your Needs',
    content:
      '**Understanding of [Client Company]\'s Needs**\n\nThrough our initial discussions, we have developed a strong understanding of the challenges and opportunities facing your organization. You require:\n\n- **Strategic clarity** to navigate a rapidly changing market landscape\n- **Operational efficiency** improvements to reduce costs while maintaining quality\n- **Scalable solutions** that can grow with your business over time\n\nOur proposed approach directly addresses these requirements with a tailored, step-by-step methodology.',
    order: 2,
  },
  {
    type: 'scope_of_service',
    title: 'Scope of Services',
    content:
      '**Scope of Services**\n\nThe following services will be provided as part of this engagement:\n\n1. **Discovery & Assessment** — Comprehensive evaluation of current state, including stakeholder interviews, process mapping, and data analysis\n2. **Strategy Development** — Creation of a customized strategic roadmap aligned with your business objectives\n3. **Implementation Support** — Hands-on assistance with executing key initiatives, including change management and training\n4. **Measurement & Optimization** — Ongoing monitoring of outcomes with data-driven adjustments to maximize results',
    order: 3,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\nUpon completion of this engagement, **[Client Company]** will receive:\n\n- **Strategic Roadmap Document** — A comprehensive plan outlining recommended initiatives, timelines, and resource requirements\n- **Implementation Playbook** — Step-by-step guidance for executing each phase of the strategy\n- **Performance Dashboard** — A custom-built dashboard for tracking KPIs and measuring success\n- **Executive Summary Report** — A concise overview of findings, recommendations, and expected outcomes',
    order: 4,
  },
  {
    type: 'timeline_milestones',
    title: 'Timeline & Milestones',
    content:
      '**Timeline & Milestones**\n\n| Phase | Duration | Key Milestones |\n|-------|----------|----------------|\n| **Discovery** | Weeks 1-2 | Stakeholder interviews, data collection, current state analysis |\n| **Strategy** | Weeks 3-4 | Analysis complete, draft recommendations, feedback session |\n| **Implementation** | Weeks 5-8 | Initiative execution, training, change management |\n| **Optimization** | Weeks 9-12 | Performance review, adjustments, final report |',
    order: 5,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nOur pricing is structured to deliver exceptional value while maintaining transparency. A detailed breakdown is provided in the pricing section below.\n\nPayment terms: 50% upon acceptance, 50% upon completion unless otherwise agreed.',
    order: 6,
  },
  {
    type: 'why_work_with_me',
    title: 'Why Work With Us',
    content:
      '**Why Work With Us**\n\nChoosing the right partner is critical to your success:\n\n- **Proven Results** — We have delivered measurable outcomes for organizations of all sizes\n- **Tailored Approach** — Every engagement is customized to your specific needs and goals\n- **Dedicated Support** — You will have direct access to senior team members throughout the project\n- **Long-Term Partnership** — We are invested in your success beyond the initial engagement',
    order: 7,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\nTo move forward with this proposal:\n\n1. **Review** this proposal and the attached terms and conditions\n2. **Schedule** a call to discuss any questions or adjustments\n3. **Accept** the proposal by signing the agreement\n4. **Begin** the engagement with a kickoff meeting\n\nWe look forward to partnering with **[Client Company]** on this important initiative.',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This proposal is valid for 30 days from the date of issue.\n2. **Payment**: 50% upon acceptance, 50% upon completion unless otherwise agreed.\n3. **Intellectual Property**: All work product created during this engagement will be owned by **[Client Company]** upon full payment.\n4. **Confidentiality**: Both parties agree to protect confidential information shared during the engagement.\n5. **Termination**: Either party may terminate with 14 days written notice.\n6. **Limitation of Liability**: Total liability shall not exceed the total fees paid under this agreement.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 2. Web Development Proposal
// ---------------------------------------------------------------------------

const webDevSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'Thank you for considering **[Your Name / Company]** for your web development needs. This proposal outlines our approach to building a modern, scalable, and user-friendly digital solution for **[Client Company]**. We are excited about the opportunity to bring **[Project Name]** to life.',
    order: 0,
  },
  {
    type: 'about_you',
    title: 'About Us',
    content:
      '**About [Your Name / Company]**\n\nWe are a team of experienced developers, designers, and product strategists who specialize in building web applications that drive business growth. Our expertise spans:\n\n- **Full-stack development** using modern frameworks and cloud infrastructure\n- **UI/UX design** focused on conversion and accessibility\n- **DevOps & deployment** ensuring reliable, scalable hosting\n- **Ongoing support** and maintenance post-launch',
    order: 1,
  },
  {
    type: 'understanding',
    title: 'Understanding Your Requirements',
    content:
      '**Understanding of [Project Name]**\n\nBased on our discovery sessions, we understand that **[Client Company]** needs a digital platform that:\n\n- **Delivers an intuitive user experience** for your target audience\n- **Handles traffic growth** without performance degradation\n- **Integrates seamlessly** with your existing tools and workflows\n- **Meets modern security and compliance standards**\n\nOur technical approach is designed to address each of these requirements.',
    order: 2,
  },
  {
    type: 'scope_of_service',
    title: 'Scope of Services',
    content:
      '**Scope of Services**\n\nThe following services will be provided:\n\n1. **Discovery & Technical Architecture** — Requirements gathering, system design, technology stack selection\n2. **UI/UX Design** — Wireframes, prototypes, visual design, and usability testing\n3. **Frontend Development** — Responsive, accessible, and performant client-side implementation\n4. **Backend Development** — API design, database architecture, business logic implementation\n5. **Testing & QA** — Automated tests, manual QA, performance testing, security audit\n6. **Deployment & Launch** — CI/CD setup, staging environment, production deployment',
    order: 3,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n**[Client Company]** will receive:\n\n- **Technical Specification Document** — Architecture decisions, data models, API contracts\n- **Design Assets** — Figma files, design system, asset library\n- **Source Code** — Fully documented codebase in private repository\n- **Deployed Application** — Live production instance with monitoring\n- **Admin Documentation** — Guide for managing the platform post-launch',
    order: 4,
  },
  {
    type: 'timeline_milestones',
    title: 'Timeline & Milestones',
    content:
      '**Timeline & Milestones**\n\n| Phase | Duration | Deliverables |\n|-------|----------|--------------|\n| **Discovery & Design** | Weeks 1-3 | Requirements sign-off, wireframes, design mockups |\n| **Core Development** | Weeks 4-8 | MVP with core features, internal demo |\n| **Integration & Testing** | Weeks 9-10 | API integration, QA, performance tuning |\n| **Launch** | Week 11 | Deployment, go-live, post-launch support |',
    order: 5,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe total investment for **[Project Name]** is detailed in the pricing section. This covers the full development lifecycle from discovery through launch.\n\nPayment milestones:\n- 30% upon project kickoff\n- 40% upon completion of core development\n- 30% upon successful launch',
    order: 6,
  },
  {
    type: 'why_work_with_me',
    title: 'Why Work With Us',
    content:
      '**Why Work With Us**\n\n- **Technical Excellence** — We use modern, battle-tested technologies and follow industry best practices\n- **Transparent Process** — Regular updates, demo sessions, and open communication throughout\n- **Quality Assurance** — Comprehensive testing ensures a polished, bug-free launch\n- **Post-Launch Support** — We stand by our work with a warranty period and ongoing support options',
    order: 7,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Review** the proposal and technical approach outlined above\n2. **Schedule** a technical deep-dive call with our lead engineers\n3. **Finalize** the project scope and timeline\n4. **Accept** the proposal to begin the discovery phase\n\nWe are eager to start building **[Project Name]** for **[Client Company]**.',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This proposal is valid for 30 days.\n2. **Payment Terms**: As outlined in the investment section above.\n3. **Intellectual Property**: All code and deliverables become the property of **[Client Company]** upon full payment.\n4. **Change Requests**: Additional scope beyond the agreed specification will be quoted separately.\n5. **Hosting**: Ongoing hosting costs are the responsibility of **[Client Company]** post-launch.\n6. **Confidentiality**: All proprietary information shared during the engagement will be protected.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 3. Marketing Services Proposal
// ---------------------------------------------------------------------------

const marketingSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are thrilled to present this marketing proposal to **[Client Company]**. Our strategy is designed to increase brand awareness, drive qualified leads, and deliver measurable ROI through a multi-channel approach. Let us help you achieve your growth objectives with **[Project Name]**.',
    order: 0,
  },
  {
    type: 'about_you',
    title: 'About Us',
    content:
      '**About [Your Name / Company]**\n\nWe are a data-driven marketing agency specializing in digital strategy, search engine optimization, content marketing, and paid media. Our team has helped dozens of companies scale their online presence and generate predictable revenue growth.\n\nCore competencies:\n- **SEO & Organic Growth** — Proven track record of ranking improvements\n- **Paid Media** — ROI-focused campaign management across all major platforms\n- **Content Strategy** — High-quality content that converts\n- **Analytics & Reporting** — Transparent, data-backed decision making',
    order: 1,
  },
  {
    type: 'understanding',
    title: 'Understanding Your Goals',
    content:
      '**Understanding [Client Company]\'s Marketing Goals**\n\nThrough our research and discussions, we have identified the following key objectives:\n\n- **Increase organic traffic** by targeting high-intent keywords in your industry\n- **Generate qualified leads** through optimized conversion funnels\n- **Build brand authority** with thought leadership content\n- **Improve ROI** on ad spend through precise targeting and optimization\n\nOur strategy is built to achieve each of these outcomes.',
    order: 2,
  },
  {
    type: 'scope_of_service',
    title: 'Scope of Services',
    content:
      '**Scope of Services**\n\n1. **SEO Audit & Strategy** — Technical SEO review, competitor analysis, keyword research, roadmap creation\n2. **Content Marketing** — Blog posts, landing pages, case studies, whitepapers\n3. **Paid Advertising** — Campaign setup, management, A/B testing, optimization across Google Ads and social\n4. **Social Media Management** — Content calendar, community management, performance reporting\n5. **Analytics & Reporting** — Custom dashboard, monthly performance reviews, actionable insights',
    order: 3,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n- **Comprehensive Marketing Strategy Document**\n- **SEO Implementation Roadmap** with prioritized recommendations\n- **Monthly Content Calendar** with 8-12 pieces of optimized content\n- **Paid Media Campaign Structure** with ad creatives and targeting\n- **Monthly Performance Reports** with insights and recommendations\n- **Quarterly Business Reviews** with strategic adjustments',
    order: 4,
  },
  {
    type: 'timeline_milestones',
    title: 'Timeline & Milestones',
    content:
      '**Timeline & Milestones**\n\n| Phase | Timeline | Key Activities |\n|-------|----------|----------------|\n| **Audit & Strategy** | Month 1 | Full audit, strategy document, goal setting |\n| **Foundation** | Month 2 | Technical fixes, content pipeline setup, campaign launch |\n| **Growth** | Months 3-4 | Content publishing, ad optimization, social scaling |\n| **Optimization** | Months 5-6 | Refinement, A/B testing, expanded targeting |',
    order: 5,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe investment for this marketing engagement is detailed in the pricing section. We offer flexible monthly billing with no long-term commitment required after the initial 3-month minimum.\n\nAll pricing includes strategy, execution, reporting, and ongoing optimization.',
    order: 6,
  },
  {
    type: 'why_work_with_me',
    title: 'Why Work With Us',
    content:
      '**Why Work With Us**\n\n- **Data-Driven Approach** — Every decision is backed by data, not guesswork\n- **Full Transparency** — You will have access to all campaign data and reporting\n- **Dedicated Account Team** — A single point of contact who knows your business\n- **Proven Track Record** — Case studies and testimonials from past clients in similar industries',
    order: 7,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Schedule** a strategy presentation call to walk through this proposal in detail\n2. **Discuss** any custom requirements or adjustments to the scope\n3. **Finalize** the agreement and set launch dates\n4. **Begin** the audit and discovery phase\n\nWe look forward to driving growth for **[Client Company]** .',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This proposal is valid for 30 days.\n2. **Payment**: Monthly billing in advance. Late payments may result in service suspension.\n3. **Contract Term**: Minimum 3-month commitment, month-to-month thereafter with 30-day notice.\n4. **Ad Spend**: Media budgets are pass-through costs billed separately from management fees.\n5. **Cancellation**: Either party may terminate with 30 days written notice after the minimum term.\n6. **Confidentiality**: All business data and strategies will be kept strictly confidential.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 4. Design Services Proposal
// ---------------------------------------------------------------------------

const designSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are excited to present this design proposal to **[Client Company]** for **[Project Name]** . Our approach combines strategic thinking with exceptional visual design to create a brand experience that resonates with your audience and drives business results.',
    order: 0,
  },
  {
    type: 'about_you',
    title: 'About Us',
    content:
      '**About [Your Name / Company]**\n\nWe are a creative design studio specializing in branding, UI/UX design, and visual communication. Our work has helped companies across industries establish strong brand identities and create memorable user experiences.\n\nOur expertise:\n- **Brand Identity** — Logos, color systems, typography, brand guidelines\n- **UI/UX Design** — Web and mobile interfaces, prototypes, design systems\n- **Visual Design** — Marketing materials, illustrations, iconography\n- **Design Strategy** — Research, positioning, creative direction',
    order: 1,
  },
  {
    type: 'understanding',
    title: 'Understanding Your Brand',
    content:
      '**Understanding [Client Company]\'s Brand**\n\nWe have taken the time to understand your brand, your market, and your goals. Key insights:\n\n- **Your audience** values authenticity and premium quality\n- **Your market** is competitive, requiring strong visual differentiation\n- **Your brand** needs to communicate trust, innovation, and reliability\n\nOur design approach will translate these insights into a cohesive visual identity.',
    order: 2,
  },
  {
    type: 'scope_of_service',
    title: 'Scope of Services',
    content:
      '**Scope of Services**\n\n1. **Brand Audit & Research** — Market analysis, competitor review, brand perception survey\n2. **Visual Identity Development** — Logo concepts, color palette, typography, brand guidelines\n3. **Application Design** — Stationery, marketing collateral, social media templates\n4. **Digital Design** — Website mockups, email templates, digital ads\n5. **Design System** — Component library, usage guidelines, asset delivery',
    order: 3,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n- **Brand Guidelines Document** — Complete visual identity rules and usage guide\n- **Logo Package** — Multiple formats (PNG, SVG, EPS) and color variations\n- **Design System** — Figma component library with UI elements\n- **Marketing Templates** — Editable templates for ongoing use\n- **Source Files** — All design files delivered in native formats',
    order: 4,
  },
  {
    type: 'timeline_milestones',
    title: 'Timeline & Milestones',
    content:
      '**Timeline & Milestones**\n\n| Phase | Duration | Deliverables |\n|-------|----------|--------------|\n| **Research & Discovery** | Week 1 | Brand audit, competitor analysis, creative brief |\n| **Concept Exploration** | Weeks 2-3 | 3 concept directions, mood boards, initial feedback |\n| **Refinement** | Weeks 4-5 | Selected direction refinement, color and typography |\n| **Finalization** | Week 6 | Brand guidelines, asset delivery, design system |',
    order: 5,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe investment for this design engagement is detailed in the pricing section. This covers all phases from research through final asset delivery.\n\nPayment terms: 50% upon acceptance, 50% upon final delivery.',
    order: 6,
  },
  {
    type: 'why_work_with_me',
    title: 'Why Work With Us',
    content:
      '**Why Work With Us**\n\n- **Strategic Foundation** — Every design decision is rooted in research and strategy\n- **Collaborative Process** — We involve you at every stage to ensure alignment\n- **Attention to Detail** — From pixel-perfect execution to brand consistency across all touchpoints\n- **Timely Delivery** — We respect deadlines and communicate proactively about timelines',
    order: 7,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Review** this proposal and the creative approach outlined\n2. **Schedule** a creative brief meeting to refine the direction\n3. **Confirm** the scope and timeline\n4. **Accept** to begin the discovery phase\n\nWe cannot wait to bring your vision to life, **[Client Contact]** .',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This proposal is valid for 30 days.\n2. **Revisions**: Two rounds of revisions are included per phase. Additional revisions will be billed at [rate].\n3. **Licensing**: Final deliverables include full usage rights for **[Client Company]** .\n4. **Payment**: 50% upfront, 50% upon final delivery.\n5. **Cancellation**: Cancellation after work has begun will be billed at the hourly rate for work completed.\n6. **Confidentiality**: All concepts and materials remain confidential until the official launch.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 5. Software Project Quote
// ---------------------------------------------------------------------------

const softwareProjectSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are pleased to present this proposal for **[Project Name]** to **[Client Company]** . Our team has the technical expertise and domain knowledge to deliver a robust, scalable software solution that meets your business requirements and exceeds your expectations.',
    order: 0,
  },
  {
    type: 'project_overview',
    title: 'Project Overview',
    content:
      '**Project Overview: [Project Name]** \n\n**[Project Name]** is a custom software initiative aimed at solving key business challenges for **[Client Company]** . The project will deliver a modern, cloud-native application with the following high-level capabilities:\n\n- **Core functionality** that streamlines critical business processes\n- **User management** with role-based access control\n- **Data analytics and reporting** for informed decision-making\n- **Integration** with existing enterprise systems\n- **Scalable architecture** to support future growth',
    order: 1,
  },
  {
    type: 'approach',
    title: 'Technical Approach',
    content:
      '**Technical Approach**\n\nWe will follow an agile methodology with two-week sprints, ensuring continuous delivery and stakeholder feedback.\n\n**Technology Stack:**\n- **Frontend**: React/Next.js with TypeScript for a responsive, modern UI\n- **Backend**: Node.js or Python with RESTful and GraphQL APIs\n- **Database**: PostgreSQL for primary data, Redis for caching\n- **Infrastructure**: AWS cloud with auto-scaling and CI/CD pipelines\n- **Security**: OAuth 2.0 authentication, encryption at rest and in transit',
    order: 2,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n- **Software Requirements Specification** — Detailed functional and non-functional requirements\n- **Architecture Document** — System design, data models, API specifications\n- **Working Software** — Fully tested and deployed application\n- **Test Suite** — Automated unit, integration, and end-to-end tests\n- **Deployment Playbook** — Infrastructure as code and deployment procedures\n- **User Documentation** — End-user guides and admin manuals',
    order: 3,
  },
  {
    type: 'timeline_phases',
    title: 'Timeline & Phases',
    content:
      '**Timeline & Phases**\n\n| Phase | Duration | Outcome |\n|-------|----------|--------|\n| **Discovery & Planning** | 2 weeks | Requirements finalization, architecture design |\n| **Sprint 1-3: Foundation** | 6 weeks | Core backend, database, authentication |\n| **Sprint 4-6: Features** | 6 weeks | Frontend implementation, API integration |\n| **Sprint 7: Testing** | 2 weeks | QA, performance testing, bug fixes |\n| **Deployment** | 1 week | Production rollout, monitoring setup |\n| **Total** | **17 weeks** | **Full working application** |',
    order: 4,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe total investment for **[Project Name]** is provided in the pricing section. This covers the full development lifecycle including project management, development, testing, and deployment.\n\nPayment schedule:\n- 25% on project kickoff\n- 25% after foundation phase\n- 25% after feature completion\n- 25% upon successful deployment',
    order: 5,
  },
  {
    type: 'team',
    title: 'Project Team',
    content:
      '**Project Team**\n\nYour dedicated team will include:\n\n- **Project Manager** — Single point of contact, sprint planning, stakeholder communication\n- **Senior Software Engineer** — Technical lead, code architecture, code reviews\n- **Software Engineers (2)** — Feature development, testing\n- **QA Engineer** — Test planning, manual and automated testing\n- **DevOps Engineer** — Infrastructure, CI/CD, monitoring (shared resource)',
    order: 6,
  },
  {
    type: 'risks_assumptions',
    title: 'Risks & Assumptions',
    content:
      '**Risks & Assumptions**\n\n**Assumptions:**\n- **[Client Company]** will provide timely access to stakeholders for requirements and feedback\n- Third-party integrations are available with documented APIs\n- The project scope will not change significantly during development\n\n**Risk Mitigation:**\n- Weekly progress reviews to catch scope creep early\n- Buffer time included in each phase for unforeseen challenges\n- Regular technical demonstrations to validate direction',
    order: 7,
  },
  {
    type: 'acceptance_criteria',
    title: 'Acceptance Criteria',
    content:
      '**Acceptance Criteria**\n\nThe project will be considered complete when:\n\n1. All agreed-upon features are implemented and passing automated tests\n2. The application meets the performance benchmarks defined in the SRS\n3. Security audit has been completed with no critical vulnerabilities\n4. User acceptance testing (UAT) has been signed off by **[Client Company]**\n5. All documentation has been delivered and reviewed',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This quote is valid for 30 days.\n2. **Scope Changes**: Changes to scope will be managed through a formal change request process.\n3. **Intellectual Property**: All code and deliverables become the property of **[Client Company]** upon final payment.\n4. **Warranty**: 90-day warranty period for bug fixes post-launch.\n5. **Support**: Ongoing support and maintenance can be provided under a separate agreement.\n6. **Confidentiality**: Both parties agree to protect proprietary information.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 6. Consulting Project Quote
// ---------------------------------------------------------------------------

const consultingProjectSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are honored to present this consulting proposal to **[Client Company]** for **[Project Name]** . Our team brings deep industry expertise and a structured methodology to help you achieve your strategic objectives. This proposal outlines our approach, deliverables, and investment required.',
    order: 0,
  },
  {
    type: 'project_overview',
    title: 'Engagement Overview',
    content:
      '**Engagement Overview: [Project Name]** \n\nThis consulting engagement is designed to help **[Client Company]** address critical business challenges and capitalize on strategic opportunities. The engagement will focus on:\n\n- **Strategic assessment** of current operations and market position\n- **Actionable recommendations** backed by data and industry best practices\n- **Implementation roadmap** with clear milestones and ownership\n- **Capability building** to ensure sustainable improvements',
    order: 1,
  },
  {
    type: 'approach',
    title: 'Our Approach',
    content:
      '**Our Approach**\n\nWe follow a proven consulting methodology:\n\n1. **Discover** — Deep dive into your business through stakeholder interviews, data analysis, and market research\n2. **Diagnose** — Identify root causes, gaps, and opportunities using analytical frameworks\n3. **Design** — Develop tailored solutions with input from your leadership team\n4. **Deliver** — Support implementation with hands-on guidance and change management\n5. **Debrief** — Measure outcomes, document learnings, and set up ongoing improvement processes',
    order: 2,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n- **Current State Assessment** — Comprehensive analysis of existing operations, processes, and performance\n- **Strategic Recommendations Report** — Prioritized initiatives with expected impact and resource requirements\n- **Implementation Roadmap** — Detailed action plan with timelines, owners, and success metrics\n- **Executive Presentations** — Board-ready summaries for stakeholder alignment\n- **Change Management Plan** — Communication strategy, training needs, adoption tracking',
    order: 3,
  },
  {
    type: 'timeline_phases',
    title: 'Timeline & Phases',
    content:
      '**Timeline & Phases**\n\n| Phase | Duration | Key Activities |\n|-------|----------|----------------|\n| **Discovery** | Weeks 1-3 | Interviews, data collection, market analysis |\n| **Diagnosis** | Weeks 4-5 | Analysis, benchmarking, gap identification |\n| **Design** | Weeks 6-8 | Solution development, validation workshops |\n| **Delivery Support** | Weeks 9-12 | Implementation guidance, progress tracking |',
    order: 4,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe total investment for this consulting engagement is detailed in the pricing section. This includes all research, analysis, recommendations, and implementation support.\n\nPayment terms: Milestone-based billing aligned with phase completion.',
    order: 5,
  },
  {
    type: 'team',
    title: 'Consulting Team',
    content:
      '**Consulting Team**\n\n- **Lead Consultant** — Senior advisor with 15+ years of industry experience\n- **Analyst** — Data collection, analysis, and research support\n- **Subject Matter Experts** — Accessed as needed for specialized domains\n- **Project Coordinator** — Scheduling, communications, logistics',
    order: 6,
  },
  {
    type: 'risks_assumptions',
    title: 'Risks & Assumptions',
    content:
      '**Risks & Assumptions**\n\n**Assumptions:**\n- **[Client Company]** leadership will be available for key workshops and interviews\n- Required data and documentation will be provided in a timely manner\n- Internal stakeholders will participate in change management activities\n\n**Risk Management:**\n- Regular steering committee meetings to address obstacles\n- Flexible resource allocation to adapt to changing needs\n- Clear escalation path for issues requiring management attention',
    order: 7,
  },
  {
    type: 'acceptance_criteria',
    title: 'Acceptance Criteria',
    content:
      '**Acceptance Criteria**\n\nThis engagement will be considered complete when:\n\n1. All deliverables have been submitted and reviewed by **[Client Company]**\n2. Final recommendations have been presented to the leadership team\n3. Implementation roadmap has been approved for execution\n4. Knowledge transfer sessions have been completed\n5. Post-engagement review has been conducted',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This proposal is valid for 30 days.\n2. **Payment**: Milestone-based invoicing with net-30 terms.\n3. **Expenses**: Travel and out-of-pocket expenses will be billed at cost.\n4. **Confidentiality**: All client data and insights will be treated as strictly confidential.\n5. **Intellectual Property**: Deliverables produced during the engagement belong to **[Client Company]** .\n6. **Termination**: Either party may terminate with 14 days written notice.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 7. Creative Project Quote
// ---------------------------------------------------------------------------

const creativeProjectSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are excited to present this creative proposal for **[Project Name]** to **[Client Company]** . Our team of experienced creatives will bring your vision to life with compelling visual storytelling and professional production quality.',
    order: 0,
  },
  {
    type: 'project_overview',
    title: 'Project Overview',
    content:
      '**Project Overview: [Project Name]** \n\nThis creative project will deliver high-quality video, photography, and multimedia content for **[Client Company]** . The content will be used across multiple channels including your website, social media, advertising, and internal communications.\n\n**Creative Goals:**\n- Produce engaging visual content that tells your brand story\n- Create assets optimized for each distribution channel\n- Maintain consistent brand identity across all deliverables\n- Deliver production-ready files on schedule and within budget',
    order: 1,
  },
  {
    type: 'approach',
    title: 'Creative Approach',
    content:
      '**Creative Approach**\n\nOur production process follows a phased approach:\n\n1. **Pre-Production** — Creative concept development, storyboarding, location scouting, talent casting, production schedule\n2. **Production** — On-location or studio shooting, professional lighting and sound, direction\n3. **Post-Production** — Editing, color grading, sound design, motion graphics, revisions\n4. **Delivery** — File transcoding, distribution-ready formats, asset management',
    order: 2,
  },
  {
    type: 'deliverables',
    title: 'Deliverables',
    content:
      '**Deliverables**\n\n- **Final Video(s)** — High-resolution master files and compressed web versions\n- **Photography** — Edited high-resolution images with usage rights\n- **B-Roll Footage** — Additional footage for future use\n- **Behind-the-Scenes Content** — Social media ready BTS clips\n- **Style Guide** — Creative direction notes for future content consistency',
    order: 3,
  },
  {
    type: 'timeline_phases',
    title: 'Timeline & Phases',
    content:
      '**Timeline & Phases**\n\n| Phase | Duration | Milestones |\n|-------|----------|------------|\n| **Pre-Production** | 2 weeks | Concept approval, storyboard sign-off, scheduling |\n| **Production** | 1 week | Shooting days, daily rushes review |\n| **Post-Production** | 3 weeks | First cut, revisions, final delivery |\n| **Delivery** | 1 week | File transcoding, asset handover |',
    order: 4,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe total investment for this creative project is detailed in the pricing section. This covers all phases from pre-production through final delivery.\n\nPayment terms: 50% upon contract signing, 25% after production wrap, 25% upon final delivery.',
    order: 5,
  },
  {
    type: 'team',
    title: 'Production Team',
    content:
      '**Production Team**\n\n- **Creative Director** — Oversees creative vision and quality\n- **Producer** — Manages schedule, budget, and logistics\n- **Director/Cinematographer** — Leads on-set production\n- **Editor** — Post-production, color grading, sound design\n- **Motion Graphics Artist** — Animation, titles, visual effects',
    order: 6,
  },
  {
    type: 'risks_assumptions',
    title: 'Risks & Assumptions',
    content:
      '**Risks & Assumptions**\n\n**Assumptions:**\n- Weather-dependent shoots will have contingency dates planned\n- Required locations and permits will be secured by **[Client Company]** where specified\n- Talent casting will commence upon contract signing\n\n**Contingency Plans:**\n- Backup indoor locations for weather-sensitive shoots\n- Additional equipment redundancies on set\n- Extended post-production buffer for complex projects',
    order: 7,
  },
  {
    type: 'acceptance_criteria',
    title: 'Acceptance Criteria',
    content:
      '**Acceptance Criteria**\n\nProject completion is confirmed when:\n\n1. All deliverables have been reviewed and approved by **[Client Company]**\n2. Technical specifications meet the requirements for each distribution channel\n3. All usage rights and licenses have been transferred\n4. Final files have been delivered in the agreed formats\n5. Project documentation and asset inventory have been provided',
    order: 8,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This quote is valid for 30 days.\n2. **Revisions**: Two rounds of revisions are included. Additional revisions billed at [rate]/hour.\n3. **Licensing**: Full commercial usage rights granted upon final payment.\n4. **Travel**: Location expenses beyond a 25-mile radius will be billed at cost.\n5. **Cancellation**: Cancellation within 48 hours of a shoot day will incur full day charges.\n6. **Payment**: Late payments may result in project delays.',
    order: 9,
  },
];

// ---------------------------------------------------------------------------
// 8. Monthly Retainer Agreement
// ---------------------------------------------------------------------------

const monthlyRetainerSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are pleased to present this Monthly Retainer Agreement to **[Client Company]** . This retainer is designed to provide you with consistent, high-quality ongoing services with predictable monthly pricing and dedicated support from our team.',
    order: 0,
  },
  {
    type: 'service_description',
    title: 'Service Description',
    content:
      '**Service Description**\n\nThis retainer agreement provides **[Client Company]** with ongoing access to our professional services on a monthly basis. The retainer covers:\n\n- **Dedicated hours** per month allocated to your account\n- **Priority response** with agreed service level commitments\n- **Strategic guidance** and regular check-in meetings\n- **Flexible allocation** of time based on your monthly priorities\n- **Continuity** with the same team members assigned to your account',
    order: 1,
  },
  {
    type: 'monthly_deliverables',
    title: 'Monthly Deliverables',
    content:
      '**Monthly Deliverables**\n\nEach month, **[Client Company]** will receive:\n\n- **[X] hours** of dedicated service time\n- **Weekly status updates** with progress against objectives\n- **Monthly strategy call** to review results and plan priorities\n- **Monthly performance report** with key metrics and recommendations\n- **Priority email support** with 4-hour response time during business hours\n\nUnused hours do not roll over to the following month.',
    order: 2,
  },
  {
    type: 'sla_response_times',
    title: 'SLA & Response Times',
    content:
      '**SLA & Response Times**\n\n| Priority Level | Response Time | Resolution Time |\n|----------------|---------------|-----------------|\n| **Critical** | 1 hour | 4 hours |\n| **High** | 4 hours | 24 hours |\n| **Normal** | 24 hours | 48 hours |\n| **Low** | 48 hours | 5 business days |\n\nBusiness hours are Monday through Friday, 9:00 AM to 6:00 PM [Timezone]. After-hours support is available at 1.5x the standard rate.',
    order: 3,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe monthly retainer fee is detailed in the pricing section. This is a flat monthly fee billed in advance.\n\nPayment terms: Net-15 from the date of invoice. The retainer renews automatically on the first of each month unless cancelled with 30 days written notice.',
    order: 4,
  },
  {
    type: 'contract_terms',
    title: 'Contract Terms',
    content:
      '**Contract Terms**\n\n- **Initial Term**: 3 months minimum commitment\n- **Renewal**: Month-to-month after initial term\n- **Cancellation**: 30 days written notice required\n- **Price Adjustment**: Rates may be adjusted annually with 60 days notice\n- **Scope Changes**: Significant changes in scope will require a new agreement',
    order: 5,
  },
  {
    type: 'out_of_scope',
    title: 'Out of Scope',
    content:
      '**Out of Scope**\n\nThe following items are not included in this retainer and will be quoted separately:\n\n- Projects requiring more than the allocated monthly hours\n- Third-party software licenses or subscription costs\n- Paid advertising budgets or media spend\n- Hardware or equipment purchases\n- Services outside the agreed service description\n- Emergency work during weekends or holidays (unless pre-approved)',
    order: 6,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Review** the retainer terms and service description\n2. **Discuss** any adjustments to scope or hours\n3. **Sign** the agreement to begin the initial term\n4. **Onboard** with a kickoff call to set priorities\n\nWe look forward to building a long-term partnership with **[Client Company]** .',
    order: 7,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This agreement is valid for 30 days.\n2. **Payment**: Monthly invoices due net-15. Late payments may result in service suspension.\n3. **Termination**: Either party may terminate with 30 days written notice after the initial term.\n4. **Confidentiality**: All work product and communications are confidential.\n5. **Non-Solicitation**: Both parties agree not to solicit each other\'s employees during the term.\n6. **Limitation of Liability**: Liability is limited to fees paid in the preceding 3 months.',
    order: 8,
  },
];

// ---------------------------------------------------------------------------
// 9. IT Support Retainer
// ---------------------------------------------------------------------------

const itSupportSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are pleased to present this IT Support Retainer to **[Client Company]** . Our comprehensive support services will keep your technology infrastructure running smoothly, minimize downtime, and provide your team with expert technical assistance when they need it most.',
    order: 0,
  },
  {
    type: 'service_description',
    title: 'Service Description',
    content:
      '**Service Description**\n\nThis IT Support Retainer provides **[Client Company]** with proactive and reactive technical support for your organization\'s technology infrastructure. Services include:\n\n- **Help Desk Support** — End-user technical support via phone, email, and chat\n- **System Monitoring** — Proactive monitoring of servers, networks, and critical systems\n- **Patch Management** — Regular updates and security patching for all managed systems\n- **Backup Management** — Automated backup verification and recovery testing\n- **Security Management** — Firewall management, antivirus, threat detection\n- **Hardware Support** — Troubleshooting and coordination of hardware repairs',
    order: 1,
  },
  {
    type: 'monthly_deliverables',
    title: 'Monthly Deliverables',
    content:
      '**Monthly Deliverables**\n\n- **[X] support tickets** included per month\n- **Unlimited help desk** support for end users\n- **Weekly system health** summary reports\n- **Monthly security** vulnerability scan and recommendations\n- **Quarterly business review** with strategic IT roadmap\n- **Annual technology audit** and infrastructure planning\n\nAdditional support tickets beyond the included allotment will be billed at [rate]/ticket.',
    order: 2,
  },
  {
    type: 'sla_response_times',
    title: 'SLA & Response Times',
    content:
      '**SLA & Response Times**\n\n| Severity | Initial Response | Target Resolution |\n|----------|-----------------|-------------------|\n| **Critical** (System down) | 30 minutes | 2 hours |\n| **High** (Major feature down) | 1 hour | 4 hours |\n| **Medium** (Minor issue) | 2 hours | 8 business hours |\n| **Low** (Question/request) | 4 hours | 24 business hours |\n\n24/7 support is available for critical issues. Non-critical requests are handled during business hours.',
    order: 3,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe monthly retainer fee is detailed in the pricing section. This covers all managed services, help desk support, and proactive maintenance.\n\n**Included:** All remote support, monitoring, and management\n**Not Included:** On-site visits (billed separately), hardware replacement, third-party software licenses',
    order: 4,
  },
  {
    type: 'contract_terms',
    title: 'Contract Terms',
    content:
      '**Contract Terms**\n\n- **Initial Term**: 6 months minimum\n- **Renewal**: Month-to-month thereafter with 30 days notice for cancellation\n- **Onboarding**: First month includes a comprehensive infrastructure audit at no additional cost\n- **Hardware**: Hardware replacement and procurement are outside the scope of this retainer\n- **Emergency Rate**: After-hours emergency support billed at 1.5x the standard hourly rate',
    order: 5,
  },
  {
    type: 'out_of_scope',
    title: 'Out of Scope',
    content:
      '**Out of Scope**\n\nThe following are not included:\n\n- Hardware purchase, replacement, or repair costs\n- Third-party software licenses or subscriptions\n- Major infrastructure projects (network redesign, cloud migration, etc.)\n- Support for unsupported or end-of-life systems\n- On-site visits (available at additional cost)\n- Services for non-employees or external partners',
    order: 6,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Review** the service description and SLA commitments\n2. **Schedule** an infrastructure discovery call\n3. **Sign** the retainer agreement\n4. **Begin** the onboarding and infrastructure audit\n\nWe are ready to ensure **[Client Company]**\'s technology runs flawlessly.',
    order: 7,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This agreement is valid for 30 days.\n2. **Access**: **[Client Company]** must provide necessary system access for monitoring and management.\n3. **Remote First**: Support is provided remotely. On-site visits are billed separately.\n4. **Data Protection**: All data handled in accordance with applicable privacy regulations.\n5. **Termination**: 30 days written notice required after the initial term.\n6. **Limitation of Liability**: Not liable for data loss; maintaining backups is a shared responsibility.',
    order: 8,
  },
];

// ---------------------------------------------------------------------------
// 10. Content Marketing Retainer
// ---------------------------------------------------------------------------

const contentMarketingSections: SectionDraft[] = [
  {
    type: 'executive_summary',
    title: 'Executive Summary',
    content:
      'We are excited to present this Content Marketing Retainer to **[Client Company]** . Our ongoing content marketing services will help you build brand authority, drive organic traffic, and generate leads through strategic, high-quality content creation and distribution.',
    order: 0,
  },
  {
    type: 'service_description',
    title: 'Service Description',
    content:
      '**Service Description**\n\nThis retainer provides **[Client Company]** with a complete content marketing service including:\n\n- **Content Strategy** — Monthly editorial calendar aligned with business goals and seasonal opportunities\n- **Content Creation** — Blog posts, articles, social media content, email newsletters\n- **Content Optimization** — SEO best practices, readability improvements, performance tracking\n- **Distribution** — Social media scheduling, email campaign setup, content syndication\n- **Analytics & Reporting** — Monthly performance dashboards and actionable insights',
    order: 1,
  },
  {
    type: 'monthly_deliverables',
    title: 'Monthly Deliverables',
    content:
      '**Monthly Deliverables**\n\nEach month, **[Client Company]** will receive:\n\n- **4 blog posts** (1,200-1,500 words each, SEO optimized)\n- **2 email newsletters** (designed and written)\n- **12 social media posts** (across 3 platforms)\n- **1 content strategy review** and monthly planning session\n- **1 performance report** with traffic, engagement, and conversion metrics\n- **1 graphic asset** per piece of content (featured images, social graphics)',
    order: 2,
  },
  {
    type: 'sla_response_times',
    title: 'SLA & Response Times',
    content:
      '**SLA & Response Times**\n\n| Request Type | Response Time |\n|-------------|---------------|\n| **Content revisions** | Within 24 hours |\n| **New content requests** | Included in next planning session |\n| **Urgent updates** | 4 hours |\n| **Strategy questions** | 12 hours |\n\nContent drafts are delivered at least 48 hours before scheduled publishing dates to allow for client review.',
    order: 3,
  },
  {
    type: 'investment',
    title: 'Investment',
    content:
      '**Investment**\n\nThe monthly retainer fee is detailed in the pricing section. This covers all content creation, optimization, distribution, and reporting.\n\n**Payment Terms:**\n- Monthly billing in advance\n- Net-15 payment terms\n- Annual commitment available with 15% discount\n\n**Additional Services** (billed separately):\n- Paid content promotion\n- Video content production\n- Whitepapers and eBooks',
    order: 4,
  },
  {
    type: 'contract_terms',
    title: 'Contract Terms',
    content:
      '**Contract Terms**\n\n- **Initial Term**: 3 months minimum\n- **Renewal**: Month-to-month after initial term\n- **Cancellation**: 30 days written notice after initial term\n- **Pricing Review**: Annual review with 60 days notice of any rate changes\n- **Content Rights**: All content created under this retainer is owned by **[Client Company]** upon payment',
    order: 5,
  },
  {
    type: 'out_of_scope',
    title: 'Out of Scope',
    content:
      '**Out of Scope**\n\nThe following are not included in this retainer:\n\n- Paid advertising campaigns or media spend\n- Website development or design changes\n- Video production (available as add-on)\n- Influencer outreach and management\n- Public relations and media outreach\n- Market research and customer surveys\n- Content translation services',
    order: 6,
  },
  {
    type: 'next_steps',
    title: 'Next Steps',
    content:
      '**Next Steps**\n\n1. **Schedule** a content strategy call to discuss goals and priorities\n2. **Review** sample content from our portfolio\n3. **Sign** the retainer agreement\n4. **Onboard** with a brand voice and style discovery session\n\nWe are excited to help **[Client Company]** tell its story and grow its audience.',
    order: 7,
  },
  {
    type: 'terms',
    title: 'Terms & Conditions',
    content:
      '**Terms & Conditions**\n\n1. **Validity**: This agreement is valid for 30 days.\n2. **Approvals**: Content will be submitted for approval at least 48 hours before publishing.\n3. **Revisions**: Each piece of content includes up to 2 rounds of revisions.\n4. **Attribution**: We may attribute the content to our agency in bylines or portfolio.\n5. **Confidentiality**: Strategy documents and campaign data remain confidential.\n6. **Termination**: Upon termination, all unpublished content drafts will be delivered to **[Client Company]** .',
    order: 8,
  },
];

// ---------------------------------------------------------------------------
// Template Assembly
// ---------------------------------------------------------------------------

function buildSections(drafts: SectionDraft[]): { type: ProposalSectionType; title: string; content: string; order: number }[] {
  return drafts.map((d) => ({
    type: d.type,
    title: d.title,
    content: d.content,
    order: d.order,
  }));
}

const DEFAULT_TEMPLATES: Omit<TemplateContent, 'createdBy'>[] = [
  {
    name: 'Professional Services Proposal',
    description: 'A comprehensive consulting and professional services proposal for strategy, operations, and advisory engagements.',
    baseTemplate: 'service',
    tone: 'professional',
    sections: buildSections(professionalServicesSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Web Development Proposal',
    description: 'A technical proposal for website and web application development projects, including design, development, and deployment.',
    baseTemplate: 'service',
    tone: 'professional',
    sections: buildSections(webDevSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Marketing Services Proposal',
    description: 'A digital marketing proposal covering SEO, content marketing, paid advertising, and social media management.',
    baseTemplate: 'service',
    tone: 'professional',
    sections: buildSections(marketingSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Design Services Proposal',
    description: 'A creative design proposal for branding, UI/UX, and visual communication projects.',
    baseTemplate: 'service',
    tone: 'professional',
    sections: buildSections(designSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Software Project Quote',
    description: 'A fixed-scope quote for custom software development projects including architecture, development, testing, and deployment.',
    baseTemplate: 'project',
    tone: 'professional',
    sections: buildSections(softwareProjectSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Consulting Project Quote',
    description: 'A strategic consulting engagement proposal for business transformation, operational improvement, and advisory services.',
    baseTemplate: 'project',
    tone: 'professional',
    sections: buildSections(consultingProjectSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Creative Project Quote',
    description: 'A creative production proposal for video, photography, and multimedia content creation projects.',
    baseTemplate: 'project',
    tone: 'professional',
    sections: buildSections(creativeProjectSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Monthly Retainer Agreement',
    description: 'An ongoing monthly retainer for professional services with dedicated hours, priority support, and predictable pricing.',
    baseTemplate: 'retainer',
    tone: 'professional',
    sections: buildSections(monthlyRetainerSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'IT Support Retainer',
    description: 'A technical support retainer for ongoing IT management, help desk support, system monitoring, and security maintenance.',
    baseTemplate: 'retainer',
    tone: 'professional',
    sections: buildSections(itSupportSections),
    pricing: DEFAULT_PRICING,
  },
  {
    name: 'Content Marketing Retainer',
    description: 'An ongoing content marketing retainer for content strategy, creation, distribution, and performance reporting.',
    baseTemplate: 'retainer',
    tone: 'professional',
    sections: buildSections(contentMarketingSections),
    pricing: DEFAULT_PRICING,
  },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Seeds default templates into the given workspace.
 * Intended to be called once during workspace bootstrap.
 */
export async function createDefaultTemplates(
  workspaceId: string,
  userId: string,
): Promise<void> {
  const now = new Date().toISOString();

  await Promise.all(
    DEFAULT_TEMPLATES.map(async (tpl) => {
      const templateRecord: ProposalTemplateRecord = {
        ...tpl,
        templateId: `ptpl_${ulid()}`,
      workspaceId,
      createdBy: userId,
      usageCount: 0,
      createdAt: now,
      updatedAt: now,
    };

      await proposalTemplateRepository.create(templateRecord);
    }),
  );

  logger.info('Default proposal templates seeded', {
    workspaceId,
    count: DEFAULT_TEMPLATES.length,
  });
}
