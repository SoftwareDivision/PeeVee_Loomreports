import re
import sys

with open('build_errors_7.txt', 'r', encoding='utf-8') as f:
    lines = f.readlines()

errors = []
for file_line in lines:
    # Example format:
    # 5: d:\KiranW\Projects\Peevee_Loomreports\PeeVeeLoomReports\backend\PeeVee.API\Controllers\UsersController.cs(33,34): error CS9035: Required member 'UserDto.Token' must be set in the object initializer or attribute constructor.
    # Note: the prefix was already stripped or the line number is from our text viewer. 
    # Actually the text viewer outputs e.g. "5: d:\...\UsersController.cs(33,34): error CS9035: Required member 'UserDto.Token' ..."
    match = re.search(r'([A-Z]:\\[^\(\)]+)\((\d+),\d+\): error CS9035: Required member \'(.*?)\'', file_line, re.IGNORECASE)
    if match:
        file_path = match.group(1)
        line_num = int(match.group(2))
        member_name = match.group(3)
        class_name, prop_name = member_name.split('.')
        errors.append((class_name, prop_name))

errors = list(set(errors)) # unique (class, prop) pairs

# Now we need to search the whole project for these properties to remove 'required' and add '= null!;'
import os

project_dir = r"d:\KiranW\Projects\Peevee_Loomreports\PeeVeeLoomReports\backend\PeeVee.API"
updated_files = 0

for root, _, files in os.walk(project_dir):
    for file in files:
        if file.endswith('.cs'):
            file_path = os.path.join(root, file)
            try:
                with open(file_path, 'r', encoding='utf-8') as f:
                    content = f.readlines()
            except Exception:
                continue
            
            modified = False
            in_class = None
            for i, line in enumerate(content):
                # Simple heuristic to track class (not perfect, but okay for DTOs/Entities)
                class_match = re.search(r'(?:class|record|struct)\s+(\w+)', line)
                if class_match:
                    in_class = class_match.group(1)
                
                for class_name, prop_name in errors:
                    if in_class == class_name and prop_name in line and 'public required ' in line:
                        content[i] = line.replace('public required ', 'public ')
                        if ' { get; set; }' in content[i] and '=' not in content[i]:
                            content[i] = content[i].replace(' { get; set; }', ' { get; set; } = null!;')
                        modified = True
            
            if modified:
                with open(file_path, 'w', encoding='utf-8') as f:
                    f.writelines(content)
                updated_files += 1

print(f"Removed 'required' from properties in {updated_files} files.")
