export interface CvTemplateData {
  id: string;
  name: string;
  description: string;
  style: string;
  latexCode: string;
  maxPages: number;
}

export interface CoverLetterTemplateData {
  id: string;
  name: string;
  description: string;
  style: string;
  latexCode: string;
  maxPages: number;
}

export class TemplateService {
  getDefaultCvTemplates(): CvTemplateData[] {
    return [
      {
        id: "modern",
        name: "Modern",
        description: "Two-column layout with colored sidebar for skills and contact info.",
        style: "modern",
        maxPages: 2,
        latexCode: `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{graphicx}
\\usepackage{parskip}

\\geometry{left=0in,right=0in,top=0in,bottom=0in}
\\definecolor{sidebar}{HTML}{2B3A4E}
\\definecolor{accent}{HTML}{3498DB}
\\definecolor{textmain}{HTML}{333333}
\\definecolor{lightgray}{HTML}{F5F5F5}

\\titleformat{\\section}{\\large\\bfseries\\color{accent}}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{12pt}{6pt}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\newcommand{\\sidebarwidth}{2.4in}
\\newcommand{\\mainwidth}{\\dimexpr\\textwidth-\\sidebarwidth-0.8in}

\\begin{document}
\\noindent
\\begin{minipage}[t]{\\sidebarwidth}
  \\colorbox{sidebar}{\\begin{minipage}[t]{\\sidebarwidth}
  \\color{white}
  \\vspace{0.3in}
  \\centering
  \\CANDIDATE_PHOTO_LINE
  {\\LARGE\\bfseries \\CANDIDATE_NAME}\\\\[6pt]
  \\vspace{0.2in}

  \\textbf{\\small Contact}\\\\[4pt]
  \\small \\CANDIDATE_CONTACT_STACK\\\\
  \\vspace{0.2in}

  \\textbf{\\small Skills}\\\\[4pt]
  \\small \\CANDIDATE_SKILLS
  \\vspace{0.3in}
\\end{minipage}}
\\end{minipage}%
\\hfill
\\begin{minipage}[t]{\\mainwidth}
  \\vspace{0.3in}

  %%SECTION:SUMMARY_START%%
{\\LARGE\\bfseries\\color{sidebar} Summary}\\par\\vspace{4pt}
  \\CANDIDATE_SUMMARY
%%SECTION:SUMMARY_END%%

  \\vspace{0.15in}
  %%SECTION:EXPERIENCE_START%%
{\\LARGE\\bfseries\\color{sidebar} Experience}\\par\\vspace{4pt}
  \\CANDIDATE_EXPERIENCE
%%SECTION:EXPERIENCE_END%%

  \\vspace{0.15in}
  %%SECTION:EDUCATION_START%%
{\\LARGE\\bfseries\\color{sidebar} Education}\\par\\vspace{4pt}
  \\CANDIDATE_EDUCATION
%%SECTION:EDUCATION_END%%

  \\vspace{0.15in}
  %%SECTION:PROJECTS_START%%
{\\LARGE\\bfseries\\color{sidebar} Projects}\\par\\vspace{4pt}
  \\CANDIDATE_PROJECTS
%%SECTION:PROJECTS_END%%
%%SECTION:CERTIFICATIONS_START%%
  \\vspace{0.15in}
  {\\LARGE\\bfseries\\color{sidebar} Certifications}\\par\\vspace{4pt}
  \\CANDIDATE_CERTIFICATIONS
%%SECTION:CERTIFICATIONS_END%%
\\end{minipage}\\hspace*{0.35in}
\\end{document}`,
      },
      {
        id: "classic",
        name: "Classic",
        description: "Traditional single-column CV with clean serif fonts.",
        style: "classic",
        maxPages: 2,
        latexCode: `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{parskip}

\\geometry{margin=1in}
\\definecolor{sectioncolor}{HTML}{1A1A2E}

\\titleformat{\\section}{\\Large\\bfseries\\color{sectioncolor}}{}{0em}{}[\\vspace{-6pt}\\rule{\\textwidth}{0.4pt}]
\\titlespacing{\\section}{0pt}{14pt}{8pt}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\begin{center}
  \\CANDIDATE_PHOTO_LINE
  {\\Huge\\bfseries \\CANDIDATE_NAME}\\\\[4pt]
  \\CANDIDATE_CONTACT_LINE
\\end{center}

%%SECTION:SUMMARY_START%%
\\section{Professional Summary}
\\CANDIDATE_SUMMARY
%%SECTION:SUMMARY_END%%

%%SECTION:EXPERIENCE_START%%
\\section{Work Experience}
\\CANDIDATE_EXPERIENCE
%%SECTION:EXPERIENCE_END%%

%%SECTION:EDUCATION_START%%
\\section{Education}
\\CANDIDATE_EDUCATION
%%SECTION:EDUCATION_END%%

%%SECTION:SKILLS_START%%
\\section{Skills}
\\CANDIDATE_SKILLS
%%SECTION:SKILLS_END%%

%%SECTION:PROJECTS_START%%
\\section{Projects}
\\CANDIDATE_PROJECTS
%%SECTION:PROJECTS_END%%

%%SECTION:CERTIFICATIONS_START%%
\\section{Certifications}
\\CANDIDATE_CERTIFICATIONS
%%SECTION:CERTIFICATIONS_END%%

\\end{document}`,
      },
      {
        id: "minimal",
        name: "Minimal",
        description: "Ultra-clean sans-serif design with generous whitespace.",
        style: "minimal",
        maxPages: 2,
        latexCode: `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{parskip}
\\usepackage{xcolor}

\\geometry{margin=1.2in}
\\definecolor{lighttext}{HTML}{666666}
\\definecolor{darktext}{HTML}{222222}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\begin{flushleft}
  {\\Huge\\bfseries\\color{darktext} \\CANDIDATE_NAME}\\\\[8pt]
  {\\color{lighttext}\\CANDIDATE_CONTACT_LINE}
\\end{flushleft}

\\vspace{0.3in}

%%SECTION:SUMMARY_START%%
{\\large\\bfseries\\color{darktext} ABOUT ME}\\par\\vspace{4pt}
\\color{lighttext}\\CANDIDATE_SUMMARY
%%SECTION:SUMMARY_END%%

\\vspace{0.25in}

%%SECTION:EXPERIENCE_START%%
{\\large\\bfseries\\color{darktext} EXPERIENCE}\\par\\vspace{4pt}
\\color{darktext}\\CANDIDATE_EXPERIENCE
%%SECTION:EXPERIENCE_END%%

\\vspace{0.25in}

%%SECTION:EDUCATION_START%%
{\\large\\bfseries\\color{darktext} EDUCATION}\\par\\vspace{4pt}
\\color{darktext}\\CANDIDATE_EDUCATION
%%SECTION:EDUCATION_END%%

\\vspace{0.25in}

%%SECTION:SKILLS_START%%
{\\large\\bfseries\\color{darktext} SKILLS}\\par\\vspace{4pt}
\\color{lighttext}\\CANDIDATE_SKILLS
%%SECTION:SKILLS_END%%

\\vspace{0.25in}

%%SECTION:PROJECTS_START%%
{\\large\\bfseries\\color{darktext} PROJECTS}\\par\\vspace{4pt}
\\color{darktext}\\CANDIDATE_PROJECTS
%%SECTION:PROJECTS_END%%

%%SECTION:CERTIFICATIONS_START%%
\\vspace{0.25in}

{\\large\\bfseries\\color{darktext} CERTIFICATIONS}\\par\\vspace{4pt}
\\color{darktext}\\CANDIDATE_CERTIFICATIONS
%%SECTION:CERTIFICATIONS_END%%

\\end{document}`,
      },
      {
        id: "creative",
        name: "Creative",
        description: "Unique layout with color accents and modern typography.",
        style: "creative",
        maxPages: 2,
        latexCode: `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\usepackage{tikz}
\\usepackage{parskip}

\\geometry{margin=1in}
\\definecolor{primary}{HTML}{E74C3C}
\\definecolor{secondary}{HTML}{2C3E50}
\\definecolor{tertiary}{HTML}{ECF0F1}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\begin{tikzpicture}[remember picture, overlay]
  \\fill[secondary] (current page.north west) rectangle ([yshift=-3cm]current page.north east);
  % The header is placed on the page itself, so it stays in the band whatever the margins.
  \\node[anchor=west,align=left,text width=\\textwidth,inner sep=0pt]
    at ([xshift=\\dimexpr1in+\\oddsidemargin\\relax,yshift=-1.5cm]current page.north west) {%
  {\\Huge\\bfseries\\color{white} \\CANDIDATE_NAME}\\\\[6pt]
  {\\small\\color{tertiary}\\CANDIDATE_CONTACT_LINE}};
\\end{tikzpicture}

% Down to just below the band.
\\vspace*{\\dimexpr3cm-1in-\\topmargin-\\headheight-\\headsep\\relax}

\\vspace{0.3in}

%%SECTION:SUMMARY_START%%
{\\large\\bfseries\\color{secondary} Profile}\\par\\vspace{4pt}
\\CANDIDATE_SUMMARY
%%SECTION:SUMMARY_END%%

\\vspace{0.15in}

%%SECTION:EXPERIENCE_START%%
{\\large\\bfseries\\color{secondary} Experience}\\par\\vspace{4pt}
\\CANDIDATE_EXPERIENCE
%%SECTION:EXPERIENCE_END%%

\\vspace{0.15in}

%%SECTION:EDUCATION_START%%
{\\large\\bfseries\\color{secondary} Education}\\par\\vspace{4pt}
\\CANDIDATE_EDUCATION
%%SECTION:EDUCATION_END%%

\\vspace{0.15in}

%%SECTION:SKILLS_START%%
{\\large\\bfseries\\color{secondary} Skills}\\par\\vspace{4pt}
\\CANDIDATE_SKILLS
%%SECTION:SKILLS_END%%

\\vspace{0.15in}

%%SECTION:PROJECTS_START%%
{\\large\\bfseries\\color{secondary} Projects}\\par\\vspace{4pt}
\\CANDIDATE_PROJECTS
%%SECTION:PROJECTS_END%%

%%SECTION:CERTIFICATIONS_START%%
\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Certifications}\\par\\vspace{4pt}
\\CANDIDATE_CERTIFICATIONS
%%SECTION:CERTIFICATIONS_END%%

\\end{document}`,
      },
    ];
  }

  getDefaultCoverLetterTemplates(): CoverLetterTemplateData[] {
    return [
      {
        id: "formal",
        name: "Formal",
        description: "Traditional business letter format with professional tone.",
        style: "formal",
        maxPages: 1,
        latexCode: `\\documentclass[11pt,a4paper]{letter}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage[hidelinks]{hyperref}
\\usepackage{parskip}

\\geometry{margin=1in}
\\definecolor{sectioncolor}{HTML}{1A1A2E}

\\signature{\\CANDIDATE_NAME}
\\address{\\CANDIDATE_NAME\\\\\\CANDIDATE_CONTACT_STACK}
\\date{\\today}

\\begin{document}
\\begin{letter}{\\JOB_COMPANY}

\\opening{Dear Hiring Manager,}

\\CANDIDATE_OPENING_PARAGRAPH

\\CANDIDATE_BODY_PARAGRAPH_1

\\CANDIDATE_BODY_PARAGRAPH_2

\\CANDIDATE_CLOSING_PARAGRAPH

\\closing{Sincerely,}

\\end{letter}
\\end{document}`,
      },
      {
        id: "modern-cover",
        name: "Modern",
        description: "Contemporary style with a header block and clean layout.",
        style: "modern",
        maxPages: 1,
        latexCode: `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage[hidelinks]{hyperref}
\\usepackage{parskip}

\\geometry{margin=1.2in}
\\definecolor{primary}{HTML}{2B3A4E}
\\definecolor{accent}{HTML}{3498DB}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\noindent
\\begin{minipage}{\\textwidth}
  \\raggedright
  {\\Huge\\bfseries\\color{primary} \\CANDIDATE_NAME}\\\\[4pt]
  {\\color{accent}\\CANDIDATE_CONTACT_LINE}
\\end{minipage}

\\vspace{0.3in}

\\noindent{\\today}

\\vspace{0.15in}

\\noindent Dear Hiring Manager,

\\vspace{0.15in}

\\CANDIDATE_OPENING_PARAGRAPH

\\vspace{0.1in}

\\CANDIDATE_BODY_PARAGRAPH_1

\\vspace{0.1in}

\\CANDIDATE_BODY_PARAGRAPH_2

\\vspace{0.1in}

\\CANDIDATE_CLOSING_PARAGRAPH

\\vspace{0.3in}

\\noindent Sincerely,\\\\[12pt]
{\\bfseries\\color{primary} \\CANDIDATE_NAME}

\\end{document}`,
      },
    ];
  }
}
