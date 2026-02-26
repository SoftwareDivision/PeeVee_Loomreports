import re
import sys

with open('cs8618_warnings.txt', 'r', encoding='utf-8') as f:
    lines = f.readlines()

warnings = []
for file_line in lines:
    # Example format:
    # 1: D:\KiranW\Projects\Peevee_Loomreports\PeeVeeLoomReports\backend\PeeVee.API\DTOs\UserLogDto.cs(25,23): warning CS8618: Non-nullable property 'Action'...
    match = re.search(r'([A-Z]:\\[^\(\)]+)\((\d+),\d+\): warning CS8618: Non-nullable property \'(.*?)\'', file_line)
    if match:
        file_path = match.group(1)
        line_num = int(match.group(2))
        prop_name = match.group(3)
        warnings.append((file_path, line_num, prop_name))

warnings = list(set(warnings)) # unique warnings
warnings.sort(key=lambda x: (x[0], -x[1])) # sort by file, then line descending

updated_files = 0
for file_path, line_num, prop_name in warnings:
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.readlines()
    
    line_idx = line_num - 1
    modified = False
    
    # Check if 'required' or '?' is already there
    if ' required ' not in content[line_idx] and '?' not in content[line_idx]:
        if 'public virtual ICollection' in content[line_idx] or 'public virtual IList' in content[line_idx] or 'public virtual List' in content[line_idx]:
           content[line_idx] = content[line_idx].replace(' { get; set; }', ' { get; set; } = new List<' + content[line_idx].split('<')[1].split('>')[0] + '>();')
           modified = True
        elif 'public ICollection' in content[line_idx] or 'public IList' in content[line_idx] or 'public List' in content[line_idx] or 'public IEnumerable' in content[line_idx]:
           inner_type_match = re.search(r'<([^>]+)>', content[line_idx])
           if inner_type_match:
               inner_type = inner_type_match.group(1)
               content[line_idx] = content[line_idx].replace(' { get; set; }', f' {{ get; set; }} = new List<{inner_type}>();')
               modified = True
        elif 'public virtual ' in content[line_idx]:
           content[line_idx] = content[line_idx].replace('public virtual ', 'public required virtual ')
           modified = True
        elif 'public ' in content[line_idx] and prop_name in content[line_idx]:
           content[line_idx] = content[line_idx].replace('public ', 'public required ')
           modified = True
        elif ' { get; set; }' in content[line_idx]:
           content[line_idx] = content[line_idx].replace(' { get; set; }', ' { get; set; } = null!;')
           modified = True

    if modified:
        with open(file_path, 'w', encoding='utf-8') as f:
            f.writelines(content)
        updated_files += 1

print(f"Updated properties in {updated_files} places.")
