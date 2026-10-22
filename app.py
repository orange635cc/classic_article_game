from flask import Flask, send_from_directory

app = Flask(__name__)


@app.route("/")
def index():
    return send_from_directory("static", "index.html")


@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory("static", filename)


if __name__ == "__main__":
    print()
    print("  文言连连看已启动 → http://127.0.0.1:5000")
    print()
    app.run(host="127.0.0.1", port=5000)