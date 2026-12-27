[Setup]
AppId=OmegaCNCStudio
AppName=Omega CNC Studio
AppVersion=1.0.0-rc.2
VersionInfoVersion=1.0.0.0
AppSupportURL=https://github.com/pastemedia/Omega-CNC-Master
AppUpdatesURL=https://github.com/pastemedia/Omega-CNC-Master/releases
UsePreviousAppDir=yes
UsePreviousTasks=yes
CloseApplications=yes
RestartApplications=no
InfoBeforeFile=Upgrade.txt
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
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
[Files]
Source: "READINESS.md"; DestDir: "{app}"
Source: "Upgrade.txt"; DestDir: "{app}"
Source: "dist\OmegaCNC.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "dist\Omega.html"; DestDir: "{app}"
Source: "dist\Machines.csv"; DestDir: "{app}"
Source: "dist\tag.csv"; DestDir: "{app}"
Source: "dist\README.md"; DestDir: "{app}"
Source: "dist\Notices\*"; DestDir: "{app}\Notices"; Flags: recursesubdirs
Source: "dist\examples\*.ocnc"; DestDir: "{app}\examples"; Flags: ignoreversion
[Icons]
Name: "{userdesktop}\Omega CNC Studio"; Filename: "{app}\OmegaCNC.exe"; Tasks: desktopicon
Name: "{group}\Install and upgrade notes"; Filename: "{app}\Upgrade.txt"
Name: "{group}\CAM examples"; Filename: "{app}\examples"
Name: "{group}\Omega CNC Studio"; Filename: "{app}\OmegaCNC.exe"
Name: "{group}\Offline planner"; Filename: "{app}\Omega.html"
