# Simple PowerShell HTTP Server for GatePass App
$port = 8000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Output "GatePass local server started successfully!"
    Write-Output "Serving files from: $(Get-Location)"
    Write-Output "Open your browser and navigate to: http://localhost:$port/"
    Write-Output "Press Ctrl+C in terminal to stop the server."

    while ($listener.IsListening) {
        try {
            $context = $listener.GetContext()
            $request = $context.Request
            $response = $context.Response
            
            $urlPath = $request.Url.LocalPath
            # Map root to index.html
            if ($urlPath -eq "/") {
                $filePath = "index.html"
            } else {
                $filePath = $urlPath.TrimStart('/')
            }
            
            $fullPath = Join-Path (Get-Location) $filePath
            
            if (Test-Path $fullPath -PathType Leaf) {
                # Read file bytes
                $content = [System.IO.File]::ReadAllBytes($fullPath)
                
                # Set content types
                if ($filePath.EndsWith(".html")) {
                    $response.ContentType = "text/html; charset=utf-8"
                } elseif ($filePath.EndsWith(".css")) {
                    $response.ContentType = "text/css"
                } elseif ($filePath.EndsWith(".js")) {
                    $response.ContentType = "application/javascript; charset=utf-8"
                } elseif ($filePath.EndsWith(".svg")) {
                    $response.ContentType = "image/svg+xml"
                }
                
                $response.ContentLength64 = $content.Length
                $response.OutputStream.Write($content, 0, $content.Length)
            } else {
                # 404 Not Found
                $response.StatusCode = 404
                $errMsg = [System.Text.Encoding]::UTF8.GetBytes("404 File Not Found: $filePath")
                $response.ContentLength64 = $errMsg.Length
                $response.OutputStream.Write($errMsg, 0, $errMsg.Length)
            }
            $response.Close()
        } catch {
            Write-Warning "Error handling request: $_"
            if ($response) { $response.Close() }
        }
    }
} catch {
    Write-Error "Failed to start listener: $_"
} finally {
    $listener.Stop()
}
