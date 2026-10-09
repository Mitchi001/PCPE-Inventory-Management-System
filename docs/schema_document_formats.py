"""Render data-dictionary blocks as Markdown, printable HTML and DOCX; no database access."""
from html import escape
from zipfile import ZipFile, ZIP_DEFLATED

def export(ROOT, blocks):
    md=[]
    html=['<!doctype html><html lang="en"><meta charset="utf-8"><title>PCPE Database Schema</title><style>body{font:11pt Georgia,serif;max-width:1200px;margin:40px auto;color:#17212b}table{border-collapse:collapse;width:100%;margin:16px 0;font:9pt Arial,sans-serif;overflow-wrap:anywhere}td,th{border:1px solid #bbc5ce;padding:6px;text-align:left;vertical-align:top}th{background:#eaf0f5}h3{break-before:page}thead{display:table-header-group}@media print{body{margin:0}@page{size:A4 landscape;margin:15mm}tr{break-inside:avoid}}</style><body>']
    ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    def para(text,heading=None):
        props=('<w:pPr><w:pStyle w:val="Heading'+str(heading)+'"/></w:pPr>') if heading else ''
        return '<w:p>'+props+'<w:r><w:t xml:space="preserve">'+escape(text)+'</w:t></w:r></w:p>'
    word=[]
    for typ,data in blocks:
        if typ=='table':
            md.extend(['| '+' | '.join(str(c).replace('|','\\|').replace('\n',' ') for c in row)+' |' for row in [data[0],['---']*len(data[0]),*data[1:]]]+[''])
            html.append('<table><thead><tr>'+''.join('<th>'+escape(c)+'</th>' for c in data[0])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+escape(c)+'</td>' for c in row)+'</tr>' for row in data[1:])+'</tbody></table>')
            widths=([2300,2100,700,850,2400,5600] if len(data[0])==6 else [13950//len(data[0])]*len(data[0]))
            w='<w:tbl><w:tblPr><w:tblW w:w="13950" w:type="dxa"/><w:tblBorders>'+''.join('<w:'+edge+' w:val="single" w:sz="4" w:color="BBC5CE"/>' for edge in ['top','left','bottom','right','insideH','insideV'])+'</w:tblBorders></w:tblPr><w:tblGrid>'+''.join(f'<w:gridCol w:w="{v}"/>' for v in widths)+'</w:tblGrid>'
            for idx,row in enumerate(data):
                w+='<w:tr><w:trPr><w:cantSplit/>'+('<w:tblHeader/>' if idx==0 else '')+'</w:trPr>'
                for width,c in zip(widths,row):
                    w+=f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/>'+('<w:shd w:fill="EAF0F5"/>' if idx==0 else '')+'</w:tcPr>'+para(c)+'</w:tc>'
                w+='</w:tr>'
            word.append(w+'</w:tbl>'+para(''))
        else:
            md.extend([('#'*int(typ[1])+' ' if typ.startswith('h') else '')+data,''])
            html.append(f'<{typ}>'+escape(data)+f'</{typ}>')
            word.append(para(data,int(typ[1]) if typ.startswith('h') else None))
    (ROOT/'manuscript-database-schema.md').write_text('\n'.join(md),encoding='utf-8')
    (ROOT/'manuscript-database-schema.html').write_text('\n'.join(html)+ '</body></html>',encoding='utf-8')
    with ZipFile(ROOT/'manuscript-database-schema.docx','w',ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
        styles=f'<w:styles xmlns:w="{ns}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>'
        for i,size in [(1,36),(2,28),(3,24)]:
            styles+=f'<w:style w:type="paragraph" w:styleId="Heading{i}"><w:name w:val="heading {i}"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="{i-1}"/>'+('<w:pageBreakBefore/>' if i==3 else '')+f'</w:pPr><w:rPr><w:b/><w:sz w:val="{size}"/></w:rPr></w:style>'
        z.writestr('word/styles.xml',styles+'</w:styles>')
        z.writestr('word/document.xml',f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="{ns}"><w:body>'+''.join(word)+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>')
