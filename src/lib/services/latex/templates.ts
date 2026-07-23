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
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage{hyperref}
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
\\newcommand{\\mainwidth}{\\dimexpr\\textwidth-\\sidebarwidth-0.4in}

\\begin{document}
\\noindent
\\begin{minipage}[t]{\\sidebarwidth}
  \\colorbox{sidebar}{\\begin{minipage}[t]{\\sidebarwidth}
  \\color{white}
  \\vspace{0.3in}
  \\centering
  \\CANDIDATE_PHOTO\\\\[6pt]
  {\\LARGE\\bfseries \\CANDIDATE_NAME}\\\\[6pt]
  \\vspace{0.2in}

  \\textbf{\\small Contact}\\\\[4pt]
  \\small \\CANDIDATE_EMAIL\\\\
  \\small \\CANDIDATE_PHONE\\\\
  \\small \\CANDIDATE_LOCATION\\\\
  \\vspace{0.2in}

  \\textbf{\\small Skills}\\\\[4pt]
  \\small \\CANDIDATE_SKILLS
  \\vspace{0.3in}
\\end{minipage}}
\\end{minipage}%
\\hfill
\\begin{minipage}[t]{\\mainwidth}
  \\vspace{0.3in}

  {\\LARGE\\bfseries\\color{sidebar} Summary}\\\\[6pt]
  \\CANDIDATE_SUMMARY

  \\vspace{0.15in}
  {\\LARGE\\bfseries\\color{sidebar} Experience}\\\\[6pt]
  \\CANDIDATE_EXPERIENCE

  \\vspace{0.15in}
  {\\LARGE\\bfseries\\color{sidebar} Education}\\\\[6pt]
  \\CANDIDATE_EDUCATION

  \\vspace{0.15in}
  {\\LARGE\\bfseries\\color{sidebar} Projects}\\\\[6pt]
  \\CANDIDATE_PROJECTS
\\end{minipage}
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
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage{hyperref}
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
  \\CANDIDATE_PHOTO\\\\[6pt]
  {\\Huge\\bfseries \\CANDIDATE_NAME}\\\\[4pt]
  \\CANDIDATE_EMAIL\\ $\\cdot$ \\CANDIDATE_PHONE\\ $\\cdot$ \\CANDIDATE_LOCATION\\\\
  \\CANDIDATE_LINKEDIN\\ $\\cdot$ \\CANDIDATE_GITHUB
\\end{center}

\\section{Professional Summary}
\\CANDIDATE_SUMMARY

\\section{Work Experience}
\\CANDIDATE_EXPERIENCE

\\section{Education}
\\CANDIDATE_EDUCATION

\\section{Skills}
\\CANDIDATE_SKILLS

\\section{Projects}
\\CANDIDATE_PROJECTS

\\section{Certifications}
\\CANDIDATE_CERTIFICATIONS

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
\\usepackage{geometry}
\\usepackage{hyperref}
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
  {\\color{lighttext}\\CANDIDATE_EMAIL\\ $|$
  \\CANDIDATE_PHONE\\ $|$
  \\CANDIDATE_LOCATION}
\\end{flushleft}

\\vspace{0.3in}

{\\large\\bfseries\\color{darktext} ABOUT ME}\\\\[6pt]
\\color{lighttext}\\CANDIDATE_SUMMARY

\\vspace{0.25in}

{\\large\\bfseries\\color{darktext} EXPERIENCE}\\\\[6pt]
\\color{darktext}\\CANDIDATE_EXPERIENCE

\\vspace{0.25in}

{\\large\\bfseries\\color{darktext} EDUCATION}\\\\[6pt]
\\color{darktext}\\CANDIDATE_EDUCATION

\\vspace{0.25in}

{\\large\\bfseries\\color{darktext} SKILLS}\\\\[6pt]
\\color{lighttext}\\CANDIDATE_SKILLS

\\vspace{0.25in}

{\\large\\bfseries\\color{darktext} PROJECTS}\\\\[6pt]
\\color{darktext}\\CANDIDATE_PROJECTS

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
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage{hyperref}
\\usepackage{enumitem}
\\usepackage{tikz}
\\usepackage{parskip}

\\geometry{margin=1in}
\\definecolor{primary}{HTML}{E74C3C}
\\definecolor{secondary}{HTML}{2C3E50}
\\definecolor{tertiary}{HTML}{ECF0F1}

\\titleformat{\\section}{\\Large\\bfseries\\color{white}}{}{0em}{}[\\tikz[baseline=(S.base)]{\\node[fill=primary,anchor=west,inner sep=6pt,rounded corners=2pt](S)at(0,0) {};\\node[anchor=west,inner sep=0pt](T)at(S.east) {\\hspace{4pt}\\color{secondary}\\thesection};}]
\\titlespacing{\\section}{0pt}{14pt}{8pt}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\begin{tikzpicture}[remember picture, overlay]
  \\fill[secondary] (current page.north west) rectangle ([yshift=-2.5cm]current page.north east);
\\end{tikzpicture}

\\vspace*{-0.6in}
\\begin{flushleft}
  {\\Huge\\bfseries\\color{white} \\CANDIDATE_NAME}\\\\[6pt]
  {\\color{tertiary}\\CANDIDATE_EMAIL\\ $\\bullet$ \\CANDIDATE_PHONE\\ $\\bullet$ \\CANDIDATE_LOCATION}
\\end{flushleft}

\\vspace{0.3in}

{\\large\\bfseries\\color{secondary} Profile}\\\\[6pt]
\\CANDIDATE_SUMMARY

\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Experience}\\\\[6pt]
\\CANDIDATE_EXPERIENCE

\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Education}\\\\[6pt]
\\CANDIDATE_EDUCATION

\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Skills}\\\\[6pt]
\\CANDIDATE_SKILLS

\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Projects}\\\\[6pt]
\\CANDIDATE_PROJECTS

\\vspace{0.15in}

{\\large\\bfseries\\color{secondary} Certifications}\\\\[6pt]
\\CANDIDATE_CERTIFICATIONS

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
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{hyperref}
\\usepackage{parskip}

\\geometry{margin=1in}
\\definecolor{sectioncolor}{HTML}{1A1A2E}

\\signature{\\CANDIDATE_NAME}
\\address{\\CANDIDATE_EMAIL\\\\\\CANDIDATE_PHONE\\\\\\CANDIDATE_LOCATION}
\\date{\\today}

\\begin{document}
\\begin{letter}{
  \\CANDIDATE_NAME\\\\
  \\CANDIDATE_EMAIL\\\\
  \\CANDIDATE_PHONE\\\\
  \\CANDIDATE_LOCATION
}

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
\\usepackage{geometry}
\\usepackage{xcolor}
\\usepackage{hyperref}
\\usepackage{parskip}

\\geometry{margin=1.2in}
\\definecolor{primary}{HTML}{2B3A4E}
\\definecolor{accent}{HTML}{3498DB}

\\setlength{\\parindent}{0pt}
\\pagestyle{empty}

\\begin{document}

\\noindent
\\begin{minipage}{\\textwidth}
  {\\Huge\\bfseries\\color{primary} \\CANDIDATE_NAME}\\\\[4pt]
  {\\color{accent}\\CANDIDATE_EMAIL\\ $|$
  \\CANDIDATE_PHONE\\ $|$
  \\CANDIDATE_LOCATION}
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
