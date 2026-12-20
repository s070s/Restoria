import { useTranslations } from "next-intl";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { nonEmptyCvGroups } from "@/lib/cv-groups";
import { splitCvEntries, type CvLayout } from "@/lib/cv-layout";
import { childHeading } from "@/lib/heading-level";
import { languageLabels } from "@/lib/language-names";
import type { CvEntryResolved, Practice } from "@/lib/readers";
import type { SectionSizing } from "@/lib/section-size";

/*
 * The FROZEN old markup of the `cv` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site now
 * draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what `Cv` drew
 * before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows up as a difference.
 * Test code only; never change it.
 */

interface CvOracleProps {
  cv: Practice["cv"];
  languages: string[];
  kicker?: string;
  title?: string;
  headings?: Partial<Record<string, string>>;
  registrationNo?: string | null;
  registrationNoLabel?: string;
  as?: "h1" | "h2";
  layout?: CvLayout;
  collapse?: boolean;
  size?: SectionSizing | null;
}

const CV_GROUPS_CLASS: Record<CvLayout, string | null> = {
  timeline: null,
  "two-column": "grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2",
  compact: null,
};

const CV_GROUP_CLASS: Record<CvLayout, string> = {
  timeline: "mt-10 first:mt-0",
  "two-column": "min-w-0",
  compact: "mt-10 first:mt-0",
};

const CV_LIST_CLASS: Record<CvLayout, string> = {
  timeline: "mt-4 space-y-5 border-l border-border pl-6",
  "two-column": "mt-4 space-y-5 border-l border-border pl-6",
  compact: "mt-4 space-y-2",
};

type GroupHeadingTag = "h2" | "h3";

function GroupHeading({ tag: Tag, children }: { tag: GroupHeadingTag; children: string }) {
  return <Tag className="text-xs font-medium tracking-[0.25em] text-gold case-labels">{children}</Tag>;
}

const CV_LINK_CLASS =
  "underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold hover:decoration-gold motion-reduce:transition-none";

function CvTitle({ entry }: { entry: CvEntryResolved }) {
  if (!entry.url) return <>{entry.title}</>;
  return (
    <a href={entry.url} target="_blank" rel="noopener noreferrer" className={CV_LINK_CLASS}>
      {entry.title}
      <NewTabText />
    </a>
  );
}

function CvEntry({ entry, layout }: { entry: CvEntryResolved; layout: CvLayout }) {
  if (layout === "compact") {
    return (
      <li className="text-sm">
        {entry.period ? <span className="text-gold">{entry.period} · </span> : null}
        <span className="font-medium text-foreground">
          <CvTitle entry={entry} />
        </span>
        {entry.subtitle ? <span className="text-muted-foreground"> — {entry.subtitle}</span> : null}
      </li>
    );
  }
  return (
    <li>
      {entry.period ? (
        <p className="text-sm tracking-widest text-gold case-labels">{entry.period}</p>
      ) : null}
      <p className="mt-1 font-display text-lg">
        <CvTitle entry={entry} />
      </p>
      {entry.subtitle ? (
        <p className="mt-0.5 text-sm text-muted-foreground">{entry.subtitle}</p>
      ) : null}
    </li>
  );
}

interface CvGroupProps {
  heading?: string;
  entries: CvEntryResolved[];
  layout: CvLayout;
  collapse: boolean;
  headingTag: GroupHeadingTag;
  showAllLabel: string;
}

function CvGroup({ heading, entries, layout, collapse, headingTag, showAllLabel }: CvGroupProps) {
  if (entries.length === 0) return null;
  const { shown, hidden } = splitCvEntries(entries, collapse);
  const listClass = CV_LIST_CLASS[layout];
  return (
    <div className={CV_GROUP_CLASS[layout]}>
      {heading ? (
        <GroupHeading tag={headingTag}>{heading}</GroupHeading>
      ) : null}
      <ol className={listClass}>
        {shown.map((entry, index) => (
          <CvEntry key={`${entry.title}-${index}`} entry={entry} layout={layout} />
        ))}
      </ol>
      {hidden.length > 0 ? (
        <details className="mt-4">
          <summary className="cursor-pointer py-2 text-sm font-medium text-gold">{showAllLabel}</summary>
          <ol className={listClass} start={shown.length + 1}>
            {hidden.map((entry, index) => (
              <CvEntry key={`${entry.title}-${shown.length + index}`} entry={entry} layout={layout} />
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}

export function CvOracle({
  cv,
  languages,
  kicker,
  title,
  headings,
  registrationNo,
  registrationNoLabel,
  as = "h2",
  layout = "timeline",
  collapse = false,
  size,
}: CvOracleProps) {
  const t = useTranslations("cv");
  const tLang = useTranslations("languageNames");
  const groups = nonEmptyCvGroups(cv);
  const number = registrationNo?.trim();
  const label = typeof registrationNoLabel === "string" ? registrationNoLabel.trim() : undefined;
  const showRegistration = Boolean(number && label);
  const spoken = languageLabels(languages, tLang);
  if (groups.length === 0 && spoken.length === 0 && !showRegistration) return null;
  const headingTag = childHeading(as);
  const groupsClass = CV_GROUPS_CLASS[layout];
  const groupBlocks = groups.map((group) => (
    <CvGroup
      key={group}
      heading={headings?.[group]}
      entries={cv[group]}
      layout={layout}
      collapse={collapse}
      headingTag={headingTag}
      showAllLabel={t("showAll", { count: cv[group].length })}
    />
  ));

  return (
    <section className="mx-auto max-w-4xl px-4 section-y md:px-6">
      <SectionHeading kicker={kicker} title={title || t("title")} as={as} />
      <SizeScope size={size}>
        <Reveal className="mt-10">
          {groupsClass && groupBlocks.length > 0 ? <div className={groupsClass}>{groupBlocks}</div> : groupBlocks}
          {spoken.length > 0 ? (
            <div className="mt-10 first:mt-0">
              {headings?.languages ? (
                <GroupHeading tag={headingTag}>{headings.languages}</GroupHeading>
              ) : null}
              <p className="mt-4 text-sm text-muted-foreground">
                {spoken.join(", ")}
              </p>
            </div>
          ) : null}
          {showRegistration ? (
            <p className="mt-10 text-sm text-muted-foreground first:mt-0">
              {label}: <span className="text-foreground">{number}</span>
            </p>
          ) : null}
        </Reveal>
      </SizeScope>
    </section>
  );
}
