import paramiko
import os
import mysql.connector
from dotenv import load_dotenv
import requests
import subprocess
 
load_dotenv()
 
# ---------- SSH CONFIG ----------
SSH_HOST = os.getenv("SSH_HOST")
SSH_USER = os.getenv("SSH_USER")
SSH_PASSWORD = os.getenv("SSH_PASSWORD")
 
# ---------- PATHS ----------
REACT_ROOT_PATH = os.getenv("REMOTE_PATH")     # /var/www/react_code
LOCAL_BASE_PATH = os.getenv("BASE_PATH")       # C:/Users/Raj/Downloads
 
# ---------- DB CONFIG ----------
DB_HOST = os.getenv("DB_HOST")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_NAME = os.getenv("DB_NAME")
 
# ---------- GITHUB CONFIG ----------
GITHUB_USERNAME = os.getenv("GITHUB_USERNAME")
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")
 
 
 
# ---------- STEP 2: DOWNLOAD DIRECTORY ----------
def download_directory(sftp, remote_dir, local_dir):
    os.makedirs(local_dir, exist_ok=True)
    for item in sftp.listdir_attr(remote_dir):
        remote_path = f"{remote_dir}/{item.filename}"
        local_path = os.path.join(local_dir, item.filename)
 
        if item.st_mode & 0o040000:  # directory
            download_directory(sftp, remote_path, local_path)
        else:
            sftp.get(remote_path, local_path)
 
# ---------- STEP 3: CREATE GITHUB REPO ----------
def create_github_repo(repo_name):
    url = "https://api.github.com/user/repos"
    headers = {
        "Authorization": f"token {GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3+json"
    }
    payload = {"name": repo_name, "private": False}
    response = requests.post(url, headers=headers, json=payload)
 
    if response.status_code == 201:
        print(f"✅ GitHub repo created: {repo_name}")
    elif response.status_code == 422:
        print(f"ℹ Repo already exists: {repo_name}")
    else:
        raise Exception(f"GitHub repo creation failed: {response.text}")
 
# ---------- STEP 4: PUSH PROJECT TO GITHUB ----------
def push_project_to_github(project_path, repo_name):
    repo_url = f"https://{GITHUB_TOKEN}@github.com/{GITHUB_USERNAME}/{repo_name}.git"
 
    def run(cmd):
        subprocess.run(cmd, cwd=project_path, check=True, shell=True)
 
    if not os.path.exists(os.path.join(project_path, ".git")):
        run("git init")
 
    run("git add .")
 
    status = subprocess.run(
        "git diff --cached --quiet",
        cwd=project_path,
        shell=True
    )
 
    if status.returncode != 0:
        run('git commit -m "Initial commit"')
    else:
        print("ℹ No changes to commit, skipping commit")
 
    run("git branch -M main")
 
    remotes = subprocess.check_output(
        "git remote",
        cwd=project_path,
        shell=True
    ).decode()
 
    if "origin" not in remotes:
        run(f"git remote add origin {repo_url}")
 
    run("git push -u origin main")
    print(f"🚀 Project pushed to GitHub: {repo_name}")
 
# ---------- RUN PIPELINE FOR SPECIFIC FOLDER ----------
def run_pipeline_for_folder(folder, unique_id=None):
    try:
        if not folder:
            raise Exception("❌ Folder name is required!")
 
        folder_display = f"{folder}-{unique_id}" if unique_id else folder
        print(f"\n🚀 Running pipeline for folder: {folder_display}")
 
        print("\n🔐 Connecting to server...")
        ssh = paramiko.SSHClient()
        ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        ssh.connect(hostname=SSH_HOST, username=SSH_USER, password=SSH_PASSWORD)
 
        sftp = ssh.open_sftp()
        print("✅ SSH + SFTP connected")
 
        print("\n📥 Downloading folder...")
        remote_folder_path = f"{REACT_ROOT_PATH}/{folder_display}"
        local_folder_path = os.path.join(LOCAL_BASE_PATH, folder_display)
 
        download_directory(sftp, remote_folder_path, local_folder_path)
        print("✅ Folder downloaded locally")
 
        print("\n🛠 Creating GitHub repo...")
        create_github_repo(folder_display)
 
        print("\n⬆ Pushing project to GitHub...")
        push_project_to_github(local_folder_path, folder_display)
 
        sftp.close()
        ssh.close()
        print("\n🎉 Pipeline completed successfully for this folder!")
 
    except Exception as e:
        print("\n❌ Pipeline failed for this folder")
        print(e)
 
 
 
# ---------- TRIGGER ----------
if __name__ == "__main__":
    import argparse
import utils.transport
import utils.session
    parser = argparse.ArgumentParser(description="Run pipeline for a specific folder")
    parser.add_argument("--folder", type=str, help="Folder name (required)")
    parser.add_argument("--unique_id", type=str, help="Unique ID (optional)")
    args = parser.parse_args()
 
    # Priority: CLI arg > env var
    folder = args.folder or os.getenv("FOLDER_NAME")
    unique_id = args.unique_id or os.getenv("UNIQUE_ID")
 
    if folder:
        run_pipeline_for_folder(folder, unique_id)
    else:
        print("❌ Folder name is required. Pass via --folder or FOLDER_NAME env var.")