param([int[]]$PhysicalPages = @(131, 132, 140, 142, 144, 148, 162))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]

function Wait-WinRtResult {
    param([object]$Operation, [type]$ResultType)
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } | Select-Object -First 1
    $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

function Wait-WinRtAction {
    param([object]$Action)
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Count -eq 1
    } | Select-Object -First 1
    $task = $asTask.Invoke($null, @($Action))
    $task.GetAwaiter().GetResult()
}

$workspace = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$pdfPath = Join-Path $workspace 'Development-of-a-Physical-Count-of-Property-and-Equipment-Inventory-Management-System-of-BISUongoing-to-be-check.pdf'
$file = Wait-WinRtResult ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdfPath)) ([Windows.Storage.StorageFile])
$pdf = Wait-WinRtResult ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
Write-Output ('PDF page count: ' + $pdf.PageCount)
foreach ($physicalPage in $PhysicalPages) {
    $output = Join-Path $PSScriptRoot ('physical-page-' + $physicalPage + '.png')
    if (Test-Path -LiteralPath $output) {
        Write-Output ('Already rendered: ' + $output)
        continue
    }
    $page = $pdf.GetPage([uint32]($physicalPage - 1))
    try {
        $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        try {
            $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
            $options.DestinationWidth = [uint32]2400
            $null = Wait-WinRtAction ($page.RenderToStreamAsync($stream, $options))
            $stream.Seek(0)
            $readable = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
            $output = Join-Path $PSScriptRoot ('physical-page-' + $physicalPage + '.png')
            if (Test-Path -LiteralPath $output) { throw ('Output already exists: ' + $output) }
            $target = [System.IO.File]::Open($output, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write)
            try { $readable.CopyTo($target) } finally { $target.Dispose() }
            Write-Output ('Rendered: ' + $output)
        } finally { $stream.Dispose() }
    } finally { $page.Dispose() }
}
[System.Environment]::Exit(0)
