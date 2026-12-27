[Setup]
AppId=OmegaCNCStudio
AppName=Omega CNC Studio
AppVersion=0.8.0
DefaultDirName={localappdata}\Programs\OmegaCNCStudio
DefaultGroupName=Omega CNC Studio
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=installer
OutputBaseFilename=Omega-Setup-x64
Compression=lzma2
SolidCompression=yes
UninstallDisplayIcon={app}\OmegaCNC.exe
WizardStyle=modern
[Files]
Source: "dist\OmegaCNC.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "dist\Omega.html"; DestDir: "{app}"
Source: "dist\Machines.csv"; DestDir: "{app}"
Source: "dist\tag.csv"; DestDir: "{app}"
Source: "dist\README.md"; DestDir: "{app}"
Source: "dist\Notices\*"; DestDir: "{app}\Notices"; Flags: recursesubdirs
Source: "dist\examples\*.ocnc"; DestDir: "{app}\examples"; Flags: ignoreversion
[Icons]
Name: "{group}\CAM examples"; Filename: "{app}\examples"
Name: "{group}\Omega CNC Studio"; Filename: "{app}\OmegaCNC.exe"
Name: "{group}\Offline planner"; Filename: "{app}\Omega.html"
